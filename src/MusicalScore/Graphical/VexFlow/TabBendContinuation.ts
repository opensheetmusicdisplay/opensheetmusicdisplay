import Vex from "vexflow";
import VF = Vex.Flow;
import { Fraction } from "../../../Common/DataObjects/Fraction";
import { Note } from "../../VoiceData/Note";
import { TabNote } from "../../VoiceData/TabNote";
import { VexFlowMeasure } from "./VexFlowMeasure";
import { VexFlowVoiceEntry } from "./VexFlowVoiceEntry";
import { unitInPixels } from "./VexFlowMusicSheetDrawer";

/** Geometry read at draw time, in the owning measure's current coordinates. */
interface BendContinuation {
    type: "rise" | "hold" | "release" | "prebend";
    endX: number;
    textLine: number;
}

interface ContinuedBend extends VF.Bend {
    text_line: number;
    setContinuationTarget(target?: () => BendContinuation): void;
}

interface BendNote extends VF.TabNote {
    getModifiers(): VF.Modifier[];
    getGlyph(): VF.Glyph & {getWidth(): number};
}

/** A deliberately small vocabulary: unsupported multi-stage/chord gestures keep their native bends. */
interface Gesture {
    type: "rise" | "hold" | "release";
    level: number;
    endLevel: number;
}

/** Supplies tied-note endpoints to the native bend modifier, without changing the source notes or ties. */
export class TabBendContinuation {
    private measure: VexFlowMeasure;

    constructor(measure: VexFlowMeasure) { this.measure = measure; }

    public configure(): void {
        for (const staffEntry of this.measure.staffEntries) {
            for (const entry of staffEntry.graphicalVoiceEntries as VexFlowVoiceEntry[]) {
                const bend: ContinuedBend = this.bend(entry);
                // Reconfigure on every draw: skyline passes, reflow and render ranges can change the endpoints.
                bend?.setContinuationTarget(undefined);
                const source: TabNote = this.source(entry);
                const gesture: Gesture = this.gesture(source);
                if (!bend || !gesture) { continue; }
                const prior: TabNote = this.neighbor(source, -1);
                const next: TabNote = this.neighbor(source, 1);
                const incoming: Gesture = this.gesture(prior);
                const outgoing: Gesture = this.gesture(next);
                const continued: boolean = !!incoming && Math.abs(incoming.endLevel - gesture.level) < 1e-8;
                const continues: boolean = !!outgoing && outgoing.type !== "rise" && gesture.endLevel > 0 &&
                    Math.abs(gesture.endLevel - outgoing.level) < 1e-8;
                let type: BendContinuation["type"];
                if (gesture.type === "rise" && (continues || incoming?.type === "release")) {
                    type = "rise";
                } else if (gesture.type === "hold" && continued) {
                    type = "hold";
                } else if (gesture.type === "hold" && continues) {
                    type = "prebend";
                } else if (gesture.type === "release" && continued) {
                    type = "release";
                }
                if (type) {
                    bend.setContinuationTarget(() => ({
                        type,
                        endX: this.endX(entry, continues ? next : undefined),
                        textLine: this.textLine(source)
                    }));
                }
            }
        }
    }

    private source(entry: VexFlowVoiceEntry): TabNote {
        const source: Note = entry?.notes.length === 1 ? entry.notes[0].sourceNote : undefined;
        return source instanceof TabNote && source.Pitch && source.Length.RealValue > 0 && source.isVisible() &&
            source.FretVisible !== false && !entry.parentVoiceEntry.IsGrace &&
            entry.vfStaveNote instanceof VF.TabNote ? source : undefined;
    }

    private entry(source: Note): VexFlowVoiceEntry {
        const index: number = source?.SourceMeasure.measureListIndex;
        return source && index >= this.measure.rules.MinMeasureToDrawIndex && index <= this.measure.rules.MaxMeasureToDrawIndex
            ? this.measure.rules.GNote(source)?.parentVoiceEntry as VexFlowVoiceEntry : undefined;
    }

    private bend(entry: VexFlowVoiceEntry): ContinuedBend {
        const note: BendNote = entry?.vfStaveNote as BendNote;
        const bends: VF.Modifier[] = note instanceof VF.TabNote ? note.getModifiers().filter(modifier => modifier instanceof VF.Bend) : [];
        return bends.length === 1 ? bends[0] as ContinuedBend : undefined;
    }

    private gesture(source: TabNote): Gesture {
        const segments: TabNote["BendArray"] = source?.BendArray;
        if (!segments?.length || segments.some(segment => !Number.isFinite(segment.bendalter) || segment.bendalter <= 0)) { return undefined; }
        const first: TabNote["BendArray"][number] = segments[0];
        if (first.preBend && first.direction === "up") {
            if (segments.length === 1) { return {type: "hold", level: first.bendalter, endLevel: first.bendalter}; }
            if (segments.length === 2 && !segments[1].preBend && segments[1].direction === "down" &&
                Math.abs(segments[1].bendalter - first.bendalter) < 1e-8) {
                return {type: "release", level: first.bendalter, endLevel: 0};
            }
        } else if (segments.length === 1) {
            return {type: first.direction === "up" ? "rise" : "release", level: first.bendalter,
                endLevel: first.direction === "up" ? first.bendalter : 0};
        }
        return undefined;
    }

    /** Use every sustain membership: a note can also be the endpoint of a hammer-on/pull-off. */
    private neighbor(source: TabNote, direction: number): TabNote {
        for (const tie of source.NoteTies) {
            const index: number = tie.Type === "" ? tie.Notes.indexOf(source) : -1;
            const other: TabNote = index >= 0 ? tie.Notes[index + direction] as TabNote : undefined;
            const entry: VexFlowVoiceEntry = this.entry(other);
            if (!other || this.source(entry) !== other || !entry.parentStaffEntry.parentMeasure.ParentStaffLine ||
                other.ParentStaff !== source.ParentStaff || other.ParentVoiceEntry.ParentVoice !== source.ParentVoiceEntry.ParentVoice ||
                other.StringNumberTab !== source.StringNumberTab || other.FretNumber !== source.FretNumber ||
                other.Pitch?.getHalfTone() !== source.Pitch?.getHalfTone()) { continue; }
            const first: TabNote = direction < 0 ? other : source;
            const last: TabNote = direction < 0 ? source : other;
            if (Fraction.plus(first.getAbsoluteTimestamp(), first.Length).Equals(last.getAbsoluteTimestamp())) { return other; }
        }
        return undefined;
    }

    /** A future measure may still have its temporary stave coordinates during skyline measurement. */
    private x(entry: VexFlowVoiceEntry, center: boolean): number {
        const note: BendNote = entry.vfStaveNote as BendNote;
        const measure: VexFlowMeasure = entry.parentStaffEntry.parentMeasure as VexFlowMeasure;
        // TabNote.setStave() measures its fret in the stave's context. The future measure has not necessarily
        // been drawn yet, so give it this draw's context while measuring, then restore its original context.
        const targetStave: VF.Stave = measure.getVFStave();
        const context: Vex.IRenderContext = targetStave.getContext();
        try {
            targetStave.setContext(this.measure.getVFStave().getContext());
            note.setStave(targetStave);
        } finally {
            targetStave.setContext(context);
        }
        const tickX: number = note.getAbsoluteX() - targetStave.getNoteStartX();
        const centerOffset: number = center ? note.getGlyph().getWidth() / 2 : -4;
        return tickX + measure.PositionAndShape.RelativePosition.x * unitInPixels +
            measure.getVFStave().getNoteStartX() - measure.getVFStave().getX() + centerOffset +
            this.measure.getVFStave().getX() - this.measure.PositionAndShape.RelativePosition.x * unitInPixels;
    }

    private endX(entry: VexFlowVoiceEntry, next: TabNote): number {
        const line: typeof this.measure.ParentStaffLine = this.measure.ParentStaffLine;
        const target: VexFlowVoiceEntry = this.entry(next);
        if (target?.parentStaffEntry.parentMeasure.ParentStaffLine === line) { return this.x(target, true); }
        const following: VexFlowVoiceEntry = this.measure.staffEntries
            .flatMap(staffEntry => staffEntry.graphicalVoiceEntries as VexFlowVoiceEntry[])
            .find(other => !other.parentVoiceEntry.IsGrace && other.parentVoiceEntry.ParentVoice === entry.parentVoiceEntry.ParentVoice &&
                other.parentVoiceEntry !== entry.parentVoiceEntry && other.vfStaveNote?.getTickContext() &&
                other.notes[0]?.sourceNote.getAbsoluteTimestamp().gt(entry.notes[0].sourceNote.getAbsoluteTimestamp()));
        // A gap/rest stops a gesture too; do not draw through a whole later measure looking for another bend.
        if (following) { return this.x(following, false); }
        return this.measure.getVFStave().getNoteEndX() - 4;
    }

    /** Keep the peak level across the connected gesture, using this measure's y even in temporary skyline passes. */
    private textLine(source: TabNote): number {
        let line: number = this.bend(this.entry(source)).text_line;
        for (const direction of [-1, 1]) {
            let current: TabNote = source;
            for (let next: TabNote = this.neighbor(current, direction); next; next = this.neighbor(current, direction)) {
                const first: Gesture = this.gesture(direction < 0 ? next : current);
                const last: Gesture = this.gesture(direction < 0 ? current : next);
                const entry: VexFlowVoiceEntry = this.entry(next);
                if (!first || !last || last.type === "rise" || first.endLevel <= 0 || Math.abs(first.endLevel - last.level) > 1e-8 ||
                    entry.parentStaffEntry.parentMeasure.ParentStaffLine !== this.measure.ParentStaffLine) { break; }
                line = Math.max(line, this.bend(entry)?.text_line ?? line);
                current = next;
            }
        }
        return line;
    }
}
