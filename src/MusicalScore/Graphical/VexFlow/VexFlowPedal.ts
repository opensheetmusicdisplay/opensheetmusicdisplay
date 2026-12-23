import Vex from "vexflow";
import { BoundingBox } from "../BoundingBox";
import { GraphicalStaffEntry } from "../GraphicalStaffEntry";
import { VexFlowVoiceEntry } from "./VexFlowVoiceEntry";
import { GraphicalPedal } from "../GraphicalPedal";
import { Pedal } from "../../VoiceData/Expressions/ContinuousExpressions/Pedal";
import { MusicSymbol } from "../MusicSymbol";
import { GraphicalMeasure } from "../GraphicalMeasure";
import { VexFlowMeasure } from "./VexFlowMeasure";
import { Fraction } from "../../../Common/DataObjects/Fraction";
import { EngravingRules } from "../EngravingRules";
import { VexFlowStaffScale } from "./VexFlowStaffScale";
/**
 * The vexflow adaptation of a pedal marking
 */
export class VexFlowPedal extends GraphicalPedal {
    /** Defines the note where the pedal starts */
    public startNote: Vex.Flow.StemmableNote;
    /** Defines the note where the pedal ends.
     *  (for pedal lines, visually, the pedal end is BEFORE the note, as in Vexflow,
     *  UNLESS pedal.EndsStave is set, in which case it ends at the end (furthest x) of the stave.
     */
    public endNote: Vex.Flow.StemmableNote;
    private vfStyle: Vex.Flow.PedalMarking.Styles = Vex.Flow.PedalMarking.Styles.BRACKET;
    public DepressText: string;
    public ReleaseText: string;
    public startVfVoiceEntry: VexFlowVoiceEntry;
    public endVfVoiceEntry: VexFlowVoiceEntry;
    public endMeasure: GraphicalMeasure;
    public ChangeBegin: boolean = false;
    public ChangeEnd: boolean = false;
    /** Whether this part of the pedal goes on from the system before: it starts at the stave's note start (after its clef,
     *  key and time signature), with (Ped.) for a pedal that starts with the Ped. sign (see EngravingRules.RenderPedalContinuationSign). */
    public ContinuesFromSystemBefore: boolean = false;
    /** Whether the pedal goes on from the system before and is released at the first note of this system: no (Ped.) */
    public ReleasedAtSystemStart: boolean = false;
    private line: number = -3;

    public EndSymbolPositionAndShape: BoundingBox = undefined;
    /**
     * Create a new vexflow pedal marking
     * @param pedal the object read by the ExpressionReader
     * @param parent the bounding box of the parent
     */
    constructor(pedal: Pedal, parent: BoundingBox, openBegin: boolean = false, openEnd: boolean = false) {
        super(pedal, parent);
        this.ChangeBegin = pedal.ChangeBegin;
        this.ChangeEnd = pedal.ChangeEnd;
        switch (this.pedalSymbol) {
            case MusicSymbol.PEDAL_SYMBOL:
                //This renders the pedal symbols in VF.
                this.vfStyle = Vex.Flow.PedalMarking.Styles.TEXT;
                this.EndSymbolPositionAndShape = new BoundingBox(this, parent);
            break;
            case MusicSymbol.PEDAL_MIXED:
                if (openBegin && openEnd) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).BRACKET_OPEN_BOTH;
                } else if (openBegin) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).BRACKET_OPEN_BEGIN;
                } else if (openEnd) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).MIXED_OPEN_END;
                } else {
                    this.vfStyle = Vex.Flow.PedalMarking.Styles.MIXED;
                }
            break;
            case MusicSymbol.PEDAL_BRACKET:
            default:
                // a resumed line (see Pedal.BeginsWithoutHook) starts like one going on from the system before
                openBegin = openBegin || pedal.BeginsWithoutHook;
                if (openBegin && openEnd) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).BRACKET_OPEN_BOTH;
                } else if (openBegin) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).BRACKET_OPEN_BEGIN;
                } else if (openEnd) {
                    this.vfStyle = (Vex.Flow.PedalMarking.Styles as any).BRACKET_OPEN_END;
                } else {
                    this.vfStyle = Vex.Flow.PedalMarking.Styles.BRACKET;
                }
            break;
        }
    }

    /**
     * Set a start note using a staff entry
     * @param graphicalStaffEntry the staff entry that holds the start note
     */
    public setStartNote(graphicalStaffEntry: GraphicalStaffEntry): boolean {
        if(!graphicalStaffEntry){
            return false;
        }
        for (const gve of graphicalStaffEntry.graphicalVoiceEntries) {
            const vve: VexFlowVoiceEntry = (gve as VexFlowVoiceEntry);
            if (vve?.vfStaveNote) {
                this.startNote = vve.vfStaveNote;
                this.startVfVoiceEntry = vve;
                return true;
            }
        }
        return false; // couldn't find a startNote
    }

    /**
     * Set an end note using a staff entry
     * @param graphicalStaffEntry the staff entry that holds the end note
     */
    public setEndNote(graphicalStaffEntry: GraphicalStaffEntry): boolean {
        // this is duplicate code from setStartNote, but if we make one general method, we add a lot of branching.
        if (!graphicalStaffEntry) {
            return false;
        }
        for (const gve of graphicalStaffEntry.graphicalVoiceEntries) {
            const vve: VexFlowVoiceEntry = (gve as VexFlowVoiceEntry);
            if (vve?.vfStaveNote) {
                this.endNote = vve.vfStaveNote;
                this.endVfVoiceEntry = vve;
                return true;
            }
        }
        return false; // couldn't find an endNote
    }

    public setEndMeasure(graphicalMeasure: GraphicalMeasure): void {
        this.endMeasure = graphicalMeasure;
    }

    public CalculateBoundingBox(): void {
        //TODO?
    }

    public setLine(line: number): void {
        this.line = line;
    }
    /**
     * Get the actual vexflow Pedal Marking used for drawing
     */
    public getPedalMarking(): Vex.Flow.PedalMarking {
        const pedalMarking: Vex.Flow.PedalMarking = new Vex.Flow.PedalMarking([this.startNote, this.endNote]);
        if (this.endMeasure) {
            (pedalMarking as any).setEndStave((this.endMeasure as VexFlowMeasure).getVFStave());
        }
        pedalMarking.setStyle(this.vfStyle);
        pedalMarking.setLine(this.line);
        pedalMarking.setCustomText(this.DepressText, this.ReleaseText);
        //If our end note is at the end of a stave, set that value
        if(!this.endVfVoiceEntry ||
            this.getPedal.EndsStave
            //|| this.endVfVoiceEntry?.parentStaffEntry === this.endVfVoiceEntry?.parentStaffEntry?.parentMeasure?.staffEntries.last()
            //   the above condition prevents the ability to stop BEFORE the last staff entry.
            //   see test_pedal_stop_before_last_staffentry and OSMD Function test - Color, compare with Beethoven - Geliebte (pedal symbols vs lines)
        ){
            (pedalMarking as any).EndsStave = true;
        }
        if (this.getPedal.BeginsStave || this.ContinuesFromSystemBefore) {
            // at a whole-measure rest, or going on from the system before: from the stave's note start
            (pedalMarking as any).BeginsStave = true;
        }
        const rules: EngravingRules = this.getPedal.ParentStartMultiExpression.SourceMeasureParent.Rules;
        // going on from the system before, a pedal that starts with the Ped. sign: (Ped.) at the start, to confirm it's still pressed
        //   (not for a pedal that the file never releases, drawn to the end of the score: e.g. Dichterliebe01's first pedal)
        (pedalMarking as any).ContinuationSign = this.ContinuesFromSystemBefore && !this.ReleasedAtSystemStart && this.getPedal.IsSign &&
            this.getPedal.ParentEndMultiExpression !== undefined && rules.RenderPedalContinuationSign;
        (pedalMarking as any).ChangeBegin = this.ChangeBegin;
        (pedalMarking as any).ChangeEnd = this.ChangeEnd;
        // discontinued: the line ends where a released one draws its end hook, without the hook
        //   (an open end, of a line going on in the next system, goes on to the end of the system instead)
        (pedalMarking as any).EndsWithoutHook = this.getPedal.EndsWithoutHook;
        // pressed again at the end note by a pedal that starts with the Ped. sign: a line ends with its hook left of that sign
        (pedalMarking as any).ChangeEndBeforeSign = this.ChangeEnd && this.getPedal.ParentEndMultiExpression?.PedalStart?.IsSign === true;
        // released and pressed again at the end note (ChangeEnd): the * or the hook this far left of the next pedal's Ped. sign
        (pedalMarking as any).render_options.change_release_margin = rules.PedalReleaseSignMarginToPedSign * 10;
        // scale the pedal marks with the staff
        const staffScale: number = (this.startNote as any)?.getStaffScale() ?? 1;
        if (staffScale !== 1) {
            VexFlowStaffScale.scaleRenderOptions((pedalMarking as any).render_options,
                ["bracket_height", "text_margin_right", "glyph_point_size", "change_release_margin", "continuation_sign_gap"], staffScale);
            (pedalMarking as any).font.size *= staffScale;
            (pedalMarking as any).render_options.staff_scale = staffScale; // for the patched fixed offsets
        }
        return pedalMarking;
    }

    public setEndsStave(endMeasure: GraphicalMeasure, endTimeStamp: Fraction): void {
        if (endTimeStamp?.gte(endMeasure.parentSourceMeasure.Duration)) {
            this.getPedal.EndsStave = true;
        }
    }

    public setBeginsStave(isRest: boolean, startTimeStamp: Fraction): void {
        if (isRest && startTimeStamp.RealValue === 0) {
            this.getPedal.BeginsStave = true;
        }
    }
}
