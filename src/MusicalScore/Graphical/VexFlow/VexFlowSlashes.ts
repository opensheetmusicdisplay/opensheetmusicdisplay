import Vex from "vexflow";
import VF = Vex.Flow;
import {Fraction} from "../../../Common/DataObjects/Fraction";
import {SlashRegion} from "../../VoiceData/SlashRegion";
import {SourceMeasure} from "../../VoiceData/SourceMeasure";
import {GraphicalMeasure} from "../GraphicalMeasure";
import {GraphicalStaffEntry} from "../GraphicalStaffEntry";
import {VexFlowMeasure} from "./VexFlowMeasure";
import {unitInPixels} from "./VexFlowMusicSheetDrawer";
import {VexFlowStaffEntry} from "./VexFlowStaffEntry";
import {VexFlowVoiceEntry} from "./VexFlowVoiceEntry";

/** Where a slash is drawn: the x position of its left edge, and the scale of its width, less than 1 where there is too little room. */
interface ISlashPlace {
    x: number;
    scale: number;
}

/** The x position of a time in a measure, and that of the slash there. */
interface IMove {
    time: number;
    from: number;
    to: number;
    scale: number;
}

/** Draws the slashes of a measure that is notated in slashes, or of the parts of it that are (see [[SlashRegion]]). */
export class VexFlowSlashes {
    /** The room for a slash in units, so that the slashes of a measure without notes keep apart. */
    private static readonly MIN_SPACING: number = 3;
    /** How far a slash leans to the right, and its horizontal thickness, in staff spaces. */
    private static readonly SLANT: number = 1.1;
    private static readonly THICKNESS: number = 0.65;
    private static readonly WIDTH: number = VexFlowSlashes.SLANT + VexFlowSlashes.THICKNESS;
    /** The least distance from a slash to what follows it, in staff spaces. */
    private static readonly MARGIN: number = 0.5;
    /** The scale of the width of a slash where the notes around it leave no room at all. */
    private static readonly SCALE_WITHOUT_ROOM: number = 0.2;
    /** The room for the notehead before a slash, in staff spaces. */
    private static readonly NOTEHEAD_ROOM: number = 1.5;

    /** The width a vertical measure needs for the slashes of its staves, 0 without slashes. The notes of other staves can be fewer. */
    public static minimumWidth(measures: GraphicalMeasure[]): number {
        let width: number = 0;
        for (const measure of measures) {
            const sourceMeasure: SourceMeasure = measure.parentSourceMeasure;
            let widthOfAll: number = 0; // for short regions next to each other
            for (const region of VexFlowSlashes.regionsOf(measure)) {
                width = Math.max(width, VexFlowSlashes.MIN_SPACING * sourceMeasure.Duration.RealValue / VexFlowSlashes.timeApart(measure, region));
                widthOfAll += VexFlowSlashes.MIN_SPACING * region.Times.length;
            }
            width = Math.max(width, widthOfAll);
        }
        return width;
    }

    /** The time from the slashes of a region to the next slash or note, which needs the room for a slash. The whole measure
     *  for a single slash at the time of a note, which has its room already, or without notes in the staff. */
    private static timeApart(measure: GraphicalMeasure, region: SlashRegion): number {
        if (region.Times.length > 1) {
            return region.slashDuration.RealValue;
        }
        const wholeMeasure: number = measure.parentSourceMeasure.Duration.RealValue;
        const fromNotes: number[] = measure.staffEntries.filter(entry => entry.graphicalVoiceEntries.length > 0)
            .map(entry => Math.abs(entry.relInMeasureTimestamp.RealValue - region.start.RealValue));
        if (fromNotes.includes(0)) {
            return wholeMeasure;
        }
        return Math.max(region.slashDuration.RealValue, Math.min(wholeMeasure, ...fromNotes));
    }

    /** Whether the staff entry, e.g. of a chord symbol, is over slashes that stand without notes at its time. */
    public static standsWithoutNotes(staffEntry: GraphicalStaffEntry): boolean {
        const measure: GraphicalMeasure = staffEntry.parentMeasure;
        return staffEntry.graphicalVoiceEntries.length === 0 &&
            measure.parentSourceMeasure.isInSlashes(measure.ParentStaff.idInMusicSheet, staffEntry.relInMeasureTimestamp);
    }

    private static hasDrawnNotes(staffEntry: GraphicalStaffEntry): boolean {
        return staffEntry.graphicalVoiceEntries.some(voiceEntry => voiceEntry.notes.some(note => !note.sourceNote.ReplacedBySlash));
    }

    /** Places the staff entries of a measure that have no drawn notes over its slashes, e.g. for chord symbols and the cursor. On a
     *  narrow page, a slash can need another place than the note it replaces. */
    public static placeStaffEntries(measure: VexFlowMeasure): void {
        if (VexFlowSlashes.regionsOf(measure).length === 0) {
            return;
        }
        const places: [number, number][] = VexFlowSlashes.placesOfTimes(measure);
        const moves: IMove[] = VexFlowSlashes.movesToSlashes(measure, places);
        for (const staffEntry of measure.staffEntries as VexFlowStaffEntry[]) {
            const time: number = staffEntry.relInMeasureTimestamp.RealValue;
            if (VexFlowSlashes.standsWithoutNotes(staffEntry) && !staffEntry.vfInStaffInstructionNote) {
                staffEntry.PositionAndShape.RelativePosition.x = VexFlowSlashes.middleOfSlashAt(measure, time, places, moves) / unitInPixels;
            } else if (staffEntry.graphicalVoiceEntries.length > 0 && !VexFlowSlashes.hasDrawnNotes(staffEntry)) {
                staffEntry.PositionAndShape.RelativePosition.x +=
                    (VexFlowSlashes.move(time, places, moves) - VexFlowSlashes.interpolate(places, time)) / unitInPixels;
            }
        }
    }

    /** The x position of the middle of a slash at the time, or of the place between slashes, relative like that of a VexFlow note
     *  (Note.getAbsoluteX()). */
    public static middleOfSlashAt(measure: VexFlowMeasure, time: number, places: [number, number][] = VexFlowSlashes.placesOfTimes(measure),
                                  moves: IMove[] = VexFlowSlashes.movesToSlashes(measure, places)): number {
        const scale: number = moves.find(move => VexFlowSlashes.isSameTime(move.time, time))?.scale ?? 1;
        return VexFlowSlashes.move(time, places, moves) + VexFlowSlashes.slashWidth(measure) * scale / 2;
    }

    /** How far the slashes of the measure are from the x positions of their times, by time. Its drawn notes and its end stay. */
    private static movesToSlashes(measure: VexFlowMeasure, places: [number, number][]): IMove[] {
        const moves: IMove[] = [];
        VexFlowSlashes.placesOfSlashes(measure, places).forEach(({x, scale}, time) =>
            moves.push({time, from: VexFlowSlashes.interpolate(places, time), to: x, scale}));
        const drawnTimes: number[] = measure.staffEntries.filter(entry => VexFlowSlashes.hasDrawnNotes(entry))
            .map(entry => entry.relInMeasureTimestamp.RealValue);
        for (const time of [...drawnTimes, measure.parentSourceMeasure.Duration.RealValue]) {
            if (!moves.some(move => VexFlowSlashes.isSameTime(move.time, time))) {
                const x: number = VexFlowSlashes.interpolate(places, time);
                moves.push({time, from: x, to: x, scale: 1});
            }
        }
        return moves.sort((a, b) => a.time - b.time);
    }

    /** The x position of a time, moved like the slashes around it, so that everything stays in order. */
    private static move(time: number, places: [number, number][], moves: IMove[]): number {
        const next: number = moves.findIndex(move => move.time > time - Fraction.FloatInaccuracyTolerance);
        if (next <= 0 || VexFlowSlashes.isSameTime(moves[next].time, time)) {
            return moves[Math.max(next, 0)].to;
        }
        const [before, after]: IMove[] = moves.slice(next - 1, next + 1);
        const share: number = (VexFlowSlashes.interpolate(places, time) - before.from) / (after.from - before.from);
        return before.to + (after.to - before.to) * Math.min(Math.max(share, 0), 1);
    }

    private static isSameTime(a: number, b: number): boolean {
        return Math.abs(a - b) < Fraction.FloatInaccuracyTolerance;
    }

    public static draw(ctx: Vex.IRenderContext, measure: VexFlowMeasure): void {
        const stave: VF.Stave = measure.getVFStave();
        const spacing: number = stave.getSpacingBetweenLines();
        const middleY: number = stave.getYForLine((stave.getNumLines() - 1) / 2);
        const group: SVGGElement = ctx.openGroup() as SVGGElement;
        group?.classList?.add("vf-slashes"); // undefined with the canvas backend
        ctx.save();
        // like the noteheads the slashes stand for
        ctx.setFillStyle(measure.rules.DefaultColorNotehead || measure.rules.DefaultColorMusic || "#000000");
        VexFlowSlashes.placesOfSlashes(measure, VexFlowSlashes.placesOfTimes(measure))
            .forEach(({x, scale}) => VexFlowSlashes.drawSlash(ctx, x, middleY, spacing, scale));
        ctx.restore();
        ctx.closeGroup();
    }

    private static slashWidth(measure: VexFlowMeasure): number {
        return VexFlowSlashes.WIDTH * measure.getVFStave().getSpacingBetweenLines();
    }

    /** The width of a slash with the distance to what follows it. */
    private static widthOf(measure: VexFlowMeasure): number {
        return VexFlowSlashes.slashWidth(measure) + VexFlowSlashes.MARGIN * measure.getVFStave().getSpacingBetweenLines();
    }

    /** The x positions of the left edges of the slashes in the measure by time: on their times, but moved if they are too close,
     *  so that they keep apart, and between the note before them (or the start of the measure) and the note or barline after them. */
    private static placesOfSlashes(measure: VexFlowMeasure, places: [number, number][]): Map<number, ISlashPlace> {
        const slashes: {time: number, width: number, left: number, right: number}[] = VexFlowSlashes.regionsOf(measure).flatMap(region => {
            const width: number = VexFlowSlashes.widthOf(measure);
            const [left, right]: [number, number] = VexFlowSlashes.roomFor(measure, places, region);
            return region.Times.map(time => ({time, width, left, right}));
        });
        const slashPlaces: Map<number, ISlashPlace> = new Map<number, ISlashPlace>();
        for (const left of new Set<number>(slashes.map(slash => slash.left))) {
            const group: typeof slashes = slashes.filter(slash => slash.left === left); // the slashes after the same note
            const last: number = group.length - 1;
            const roomPerWidth: number = (group[last].right - left) / group.reduce((sum, slash) => sum + slash.width, 0);
            const scale: number = roomPerWidth > 0 ? Math.min(1, roomPerWidth) : VexFlowSlashes.SCALE_WITHOUT_ROOM;
            const xs: number[] = group.map(slash => VexFlowSlashes.interpolate(places, slash.time));
            for (let i: number = last; i >= 0; i--) {
                xs[i] = Math.min(xs[i], Math.min(group[i].right, xs[i + 1] ?? group[i].right) - group[i].width * scale);
            }
            for (let i: number = 0; i <= last; i++) {
                xs[i] = Math.max(xs[i], i > 0 ? xs[i - 1] + group[i - 1].width * scale : left);
                slashPlaces.set(group[i].time, {x: xs[i], scale});
            }
        }
        return slashPlaces;
    }

    /** The x positions between which there is room for the slashes of a region: after the notehead before them, or from the start of
     *  the measure, and to the note after them, or the barline. */
    private static roomFor(measure: VexFlowMeasure, places: [number, number][], region: SlashRegion): [number, number] {
        const noteTimes: Fraction[] = measure.staffEntries.filter(entry => VexFlowSlashes.hasDrawnNotes(entry)).map(entry => entry.relInMeasureTimestamp);
        const before: Fraction = noteTimes.filter(time => time.lt(region.start)).pop();
        const after: Fraction = noteTimes.find(time => !time.lt(region.end));
        const notehead: number = VexFlowSlashes.NOTEHEAD_ROOM * measure.getVFStave().getSpacingBetweenLines();
        return [before ? VexFlowSlashes.interpolate(places, before.RealValue) + notehead : places[0][1],
            after ? VexFlowSlashes.interpolate(places, after.RealValue) : places[places.length - 1][1]];
    }

    private static regionsOf(measure: GraphicalMeasure): SlashRegion[] {
        return measure.parentSourceMeasure.SlashRegions.get(measure.ParentStaff.idInMusicSheet) ?? [];
    }

    /** The x positions the notes of all staves have in the measure by time, from its first note position to its end. */
    private static placesOfTimes(measure: VexFlowMeasure): [number, number][] {
        const stave: VF.Stave = measure.getVFStave();
        const xByTime: Map<number, number> = new Map<number, number>();
        for (const other of measure.parentSourceMeasure.VerticalMeasureList as VexFlowMeasure[]) {
            if (!other?.isVisible() || other.isTabMeasure && other !== measure || other.NotesAreAbbreviated) {
                continue;
            }
            const offset: number = stave.getX() - other.getVFStave().getX();
            for (const staffEntry of other.staffEntries) {
                const time: number = staffEntry.relInMeasureTimestamp.RealValue;
                for (const voiceEntry of staffEntry.graphicalVoiceEntries as VexFlowVoiceEntry[]) {
                    const note: any = voiceEntry.vfStaveNote;
                    if (!note?.preFormatted || !note.tickContext || voiceEntry.parentVoiceEntry?.IsGrace || note.isCenterAligned?.()) {
                        continue;
                    }
                    // (without the shift of a note beside another voice's)
                    const x: number = note.getAbsoluteX() + offset;
                    xByTime.set(time, Math.min(x, xByTime.get(time) ?? x));
                }
            }
        }
        const start: number = stave.getNoteStartX() + (VF as any).Note.STAVEPADDING;
        if (!xByTime.has(0)) {
            xByTime.set(0, start);
        }
        xByTime.set(measure.parentSourceMeasure.Duration.RealValue, stave.getNoteEndX());
        return Array.from(xByTime.entries()).sort((a: [number, number], b: [number, number]): number => a[0] - b[0]);
    }

    /** The x position of a time: that of a note at the time, or in proportion between the notes around it. */
    private static interpolate(places: [number, number][], time: number): number {
        const next: number = places.findIndex((place: [number, number]): boolean => place[0] >= time - Fraction.FloatInaccuracyTolerance);
        if (next <= 0) {
            return places[0][1];
        }
        const [toTime, toX]: [number, number] = places[next];
        const [fromTime, fromX]: [number, number] = places[next - 1];
        return fromX + (toX - fromX) * (time - fromTime) / (toTime - fromTime);
    }

    private static drawSlash(ctx: Vex.IRenderContext, x: number, middleY: number, spacing: number, scale: number): void {
        const slant: number = spacing * VexFlowSlashes.SLANT * scale;
        const thickness: number = spacing * VexFlowSlashes.THICKNESS * scale;
        ctx.beginPath();
        ctx.moveTo(x, middleY + spacing);
        ctx.lineTo(x + thickness, middleY + spacing);
        ctx.lineTo(x + thickness + slant, middleY - spacing);
        ctx.lineTo(x + slant, middleY - spacing);
        ctx.closePath();
        ctx.fill();
    }
}
