import Vex from "vexflow";
import VF = Vex.Flow;
import {GraphicalMeasure} from "../GraphicalMeasure";
import {VexFlowMeasureRepeat} from "./VexFlowMeasureRepeat";
import {SourceMeasure} from "../../VoiceData/SourceMeasure";
import {Staff} from "../../VoiceData/Staff";
import {StaffLine} from "../StaffLine";
import {SystemLinesEnum} from "../SystemLinesEnum";
import {ClefInstruction, ClefEnum} from "../../VoiceData/Instructions/ClefInstruction";
import {KeyInstruction} from "../../VoiceData/Instructions/KeyInstruction";
import {RhythmInstruction} from "../../VoiceData/Instructions/RhythmInstruction";
import {VexFlowConverter} from "./VexFlowConverter";
import {VexFlowStaffEntry} from "./VexFlowStaffEntry";
import {VexFlowKeySignatureNote} from "./VexFlowKeySignatureNote";
import {Beam} from "../../VoiceData/Beam";
import {GraphicalNote} from "../GraphicalNote";
import {GraphicalStaffEntry} from "../GraphicalStaffEntry";
import StaveNote = VF.StaveNote;
import StemmableNote = VF.StemmableNote;
import NoteSubGroup = VF.NoteSubGroup;
import { log } from "../../../Common/Logging";
import {unitInPixels} from "./VexFlowMusicSheetDrawer";
import {Tuplet} from "../../VoiceData/Tuplet";
import {RepetitionInstructionEnum, RepetitionInstruction, AlignmentType} from "../../VoiceData/Instructions/RepetitionInstruction";
import {SystemLinePosition} from "../SystemLinePosition";
import {StemDirectionType} from "../../VoiceData/VoiceEntry";
import {GraphicalVoiceEntry} from "../GraphicalVoiceEntry";
import {VexFlowVoiceEntry} from "./VexFlowVoiceEntry";
import {Fraction} from "../../../Common/DataObjects/Fraction";
import {Voice} from "../../VoiceData/Voice";
import {EngravingRules} from "../EngravingRules";
import {OrnamentContainer} from "../../VoiceData/OrnamentContainer";
import {TechnicalInstruction, TechnicalInstructionType} from "../../VoiceData/Instructions/TechnicalInstruction";
import {PlacementEnum} from "../../VoiceData/Expressions/AbstractExpression";
import {VexFlowGraphicalNote} from "./VexFlowGraphicalNote";
import {AutoBeamOptions} from "../../../OpenSheetMusicDisplay/OSMDOptions";
import {SkyBottomLineCalculator} from "../SkyBottomLineCalculator";
import { NoteType } from "../../VoiceData/NoteType";
import { Arpeggio } from "../../VoiceData/Arpeggio";
import { GraphicalTie } from "../GraphicalTie";
import { Note } from "../../VoiceData/Note";
import { TabNote } from "../../VoiceData/TabNote";
import { CollectionUtil } from "../../../Util/CollectionUtil";
import { VexFlowStaffScale } from "./VexFlowStaffScale";

// type StemmableNote = VF.StemmableNote;

/** A format of the voices of a vertical measure (see VexFlowMeasure.format()). */
export interface IVerticalMeasureFormat {
    /** The format function, shared by the measures of the vertical measure (see VexFlowMeasure.formatVoices). */
    formatVoices: (width: number, parent: VexFlowMeasure) => void;
    /** The width the voices were justified to, in pixels. */
    justifyWidth: number;
}

export class VexFlowMeasure extends GraphicalMeasure {
    constructor(staff: Staff, sourceMeasure?: SourceMeasure, staffLine?: StaffLine, staffScale?: number) {
        super(staff, sourceMeasure, staffLine, staffScale);
        this.minimumStaffEntriesWidth = -1;

        /*
         * There is no case in which `staffLine === undefined && sourceMeasure === undefined` holds.
         * Hence, it is not necessary to specify an `else` case.
         * One can verify this through a usage search for this constructor.
         */
        if (staffLine) {
            this.rules = staffLine.ParentMusicSystem.rules;
        } else if (sourceMeasure) {
            this.rules = sourceMeasure.Rules;
        } else {
            this.rules = new EngravingRules();
        }

        this.resetLayout();
    }

    /** octaveOffset according to active clef */
    public octaveOffset: number = 3;
    /** The VexFlow Voices in the measure */
    public vfVoices: { [voiceID: number]: VF.Voice } = {};
    /** Call this function (if present) to x-format all the voices in the measure */
    public formatVoices?: (width: number, parent: VexFlowMeasure) => void;
    /** The VexFlow Ties in the measure */
    public vfTies: VF.StaveTie[] = [];
    /** The repetition instructions given as words or symbols (coda, dal segno..) */
    public vfRepetitionWords: VF.Repetition[] = [];
    /** Whether a metronome mark is drawn on this staff measure (they are drawn on the first visible staff). */
    public hasMetronomeMark: boolean = false;
    /** The VexFlow Stave (= one measure in a staffline) */
    protected stave!: VF.Stave;
    /** VexFlow StaveConnectors (vertical lines) */
    protected connectors: VF.StaveConnector[] = [];
    /** Intermediate object to construct beams */
    private beams: { [voiceID: number]: [Beam, VexFlowVoiceEntry[]] [] } = {};
    /** Beams created by (optional) autoBeam function. */
    private autoVfBeams: VF.Beam[] = [];
    /** Beams of tuplet notes created by (optional) autoBeam function. */
    private autoTupletVfBeams: VF.Beam[] = [];
    /** VexFlow Beams */
    private vfbeams: { [voiceID: number]: VF.Beam[] } = {};
    /** The beams across staves whose last staff is this measure's (see isCrossStaffBeam()), with their VexFlow beams.
     *  Drawn after all staves of the system, when the notes of every staff are at their final y (see drawCrossStaffBeams()). */
    private crossStaffBeams: [Beam, VF.Beam][] = [];
    /** The room reserved below the upper staff and above the lower staff for the beams between staves in crossStaffBeams, see
     *  reserveCrossStaffBeamSpace(). */
    private crossStaffBeamRooms: Map<VF.Beam, CrossStaffBeamRoom> = new Map<VF.Beam, CrossStaffBeamRoom>();
    /** The tuplets of notes on a beam across staves, drawn after that beam (see drawCrossStaffTuplets()). */
    private crossStaffTuplets: VF.Tuplet[] = [];
    /** Intermediate object to construct tuplets */
    protected tuplets: { [voiceID: number]: [Tuplet, VexFlowVoiceEntry[]][] } = {};
    /** VexFlow Tuplets */
    private vftuplets: { [voiceID: number]: VF.Tuplet[] } = {};
    // The engraving rules of OSMD.
    public rules: EngravingRules;

    /** Repeat unit drawn in place of this measure's note content, if any. */
    public MeasureRepeat: VexFlowMeasureRepeat;

    /** The staff scale the repeat barlines are laid out for: the score's largest visible staff scale, at least 1, since all
     *  staves share the barline x. Set by VexFlowMusicSheetCalculator before the systems are built.
     */
    public RepeatLayoutScale: number = 1;

    public get NotesAreAbbreviated(): boolean {
        return this.MeasureRepeat !== undefined;
    }

    /** Scales a clef, key or time signature of the stave by getStaffScale(). VexFlow draws them in a fixed size. */
    protected scaleStaveModifier(modifier: any): void {
        const scale: number = this.getStaffScale(this.rules);
        if (scale === 1 || !modifier) {
            return;
        }
        if (modifier.osmdModifiersScaled) {
            // Stave.setClef() on an existing clef (addClefAtEnd() over an invisible end clef) calls Clef.setType(), which
            //   creates the glyphs again in full size, but keeps the scaled width and padding.
            if (modifier instanceof VF.Clef && (modifier as any).glyph !== (modifier as any).osmdScaledGlyph) {
                this.scaleClefGlyphs(modifier, scale);
            }
            return;
        }
        modifier.osmdModifiersScaled = true;
        if (modifier instanceof VF.Clef || modifier instanceof VF.KeySignature || modifier instanceof VF.TimeSignature) {
            // the space before it. Only this staff's modifiers move: Stave.formatBegModifiers() aligns the note starts.
            (modifier as any).padding *= scale;
        }
        if (modifier instanceof VF.Clef) {
            this.scaleClefGlyphs(modifier, scale);
            (modifier as any).setWidth(modifier.getWidth() * scale);
        } else if (modifier instanceof VF.KeySignature) {
            (modifier as any).glyphFontScale *= scale; // the glyphs are created when it's formatted
        } else if (modifier instanceof VF.TimeSignature) {
            const timeSig: any = modifier;
            timeSig.point *= scale;
            timeSig.setTimeSig(timeSig.timeSpec);
            timeSig.setWidth(timeSig.timeSig.glyph.getMetrics().width);
        }
    }

    /** Scales the glyph and the annotation (e.g. the 8 of an octave clef) of a clef, see scaleStaveModifier(). */
    private scaleClefGlyphs(clef: any, scale: number): void {
        VexFlowStaffScale.scaleClefGlyph(clef, scale);
        if (clef.attachment) {
            clef.attachment.setPoint(clef.annotation.point * scale);
            clef.attachment.reset();
            clef.attachment.setXShift(clef.annotation.x_shift * scale);
        }
        clef.osmdScaledGlyph = clef.glyph;
    }

    /** Scales all modifiers of the stave, see scaleStaveModifier(). */
    protected scaleStaveModifiers(): void {
        if (this.getStaffScale(this.rules) === 1) {
            return;
        }
        for (const modifier of this.stave.getModifiers()) {
            this.scaleStaveModifier(modifier);
        }
    }

    // Sets the absolute coordinates of the VFStave on the canvas
    public setAbsoluteCoordinates(x: number, y: number): void {
        this.stave.setX(x).setY(y);
    }

    /**
     * Reset all the geometric values and parameters of this measure and put it in an initialized state.
     * This is needed to evaluate a measure a second time by system builder.
     */
    public resetLayout(): void {
        // Take into account some space for the begin and end lines of the stave
        // Will be changed when repetitions will be implemented
        //this.beginInstructionsWidth = 20 / UnitInPixels;
        //this.endInstructionsWidth = 20 / UnitInPixels;

        // TODO save beginning and end bar type, set these again after new stave.

        const staffScale: number = this.getStaffScale(this.rules);
        this.stave = new VF.Stave(0, 0, 0, {
            fill_style: this.rules.StaffLineColor,
            space_above_staff_ln: 0,
            space_below_staff_ln: 0,
            spacing_between_lines_px: unitInPixels * staffScale, // VexFlow's default 10 at scale 1
            staff_scale: staffScale, // see Stave.getStaffScale() in the VexFlow patch
        } as any);
        if (this.InitiallyActiveClef) {
            (this.stave as any).clef = VexFlowConverter.Clef(this.InitiallyActiveClef).type;
            // Vexflow sets stave.clef to treble by default. It needs this info e.g. for key signature accidentals on new key sig
        }
        (this.stave as any).MeasureNumber = this.MeasureNumber; // for debug info. vexflow automatically uses stave.measure for rendering measure numbers
        // also see VexFlowMusicSheetDrawer.drawSheet() for some other vexflow default value settings (like default font scale)
        this.hasMetronomeMark = false;
        this.vfRepetitionWords = []; // the modifiers were discarded with the old stave above, so don't keep stale entries

        if (this.ParentStaff) {
            this.setLineNumber(this.ParentStaff.StafflineCount);
        }
        // constructor sets beginning and end bar type to standard

        this.stave.setBegBarType(VF.Barline.type.NONE); // technically not correct, but we'd need to set the next measure's beginning bar type
        if (this.parentSourceMeasure && this.parentSourceMeasure.endingBarStyleEnum === SystemLinesEnum.None) {
            // fix for vexflow ignoring ending barline style after new stave, apparently
            this.stave.setEndBarType(VF.Barline.type.NONE);
        }
        // the correct bar types seem to be set later

        this.updateInstructionWidth();
    }

    public clean(): void {
        this.vfTies.length = 0;
        this.connectors = [];
        // Clean up instructions
        this.resetLayout();
    }

    /**
     * returns the x-width (in units) of a given measure line {SystemLinesEnum}.
     * @param line
     * @returns the x-width in osmd units
     */
    public getLineWidth(line: SystemLinesEnum): number {
        switch (line) {
            // return 0 for the normal lines, as the line width will be considered at the updateInstructionWidth() method using the stavemodifiers.
            // case SystemLinesEnum.SingleThin:
            //     return 5.0 / unitInPixels;
            // case SystemLinesEnum.DoubleThin:
            //     return 5.0 / unitInPixels;
            //     case SystemLinesEnum.ThinBold:
            //     return 5.0 / unitInPixels;
            // but just add a little extra space for repetitions (cosmetics), and for grown repeat dots:
            case SystemLinesEnum.BoldThinDots:
                return 10.0 / unitInPixels + this.getRepeatDotsGrowth().forward;
            case SystemLinesEnum.DotsThinBold:
                return 10.0 / unitInPixels + this.getRepeatDotsGrowth().backward;
            case SystemLinesEnum.DotsBoldBoldDots: { // :||: = repeat ends, another repeat starts in next measure
                // MusicSystemBuilder gives half to each of the two measures
                const growth: RepeatDotsGrowth = this.getRepeatDotsGrowth();
                return 10.0 / unitInPixels + this.rules.RepeatEndStartPadding + growth.forward + growth.backward;
            }
            default:
                return 0;
        }
    }

    /**
     * adds the given clef to the begin of the measure.
     * This has to update/increase BeginInstructionsWidth.
     * @param clef
     */
    public addClefAtBegin(clef: ClefInstruction): void {
        if (!this.rules.RenderClefsAtBeginningOfStaffline) {
            return;
        }
        this.octaveOffset = clef.OctaveOffset;
        if (clef.ClefType === ClefEnum.TAB) {
            this.stave.addClef("tab", undefined, undefined, undefined);
        } else {
        const vfclef: { type: string, size: string, annotation: string } = VexFlowConverter.Clef(clef, "default");
        this.stave.addClef(vfclef.type, vfclef.size, vfclef.annotation, VF.StaveModifier.Position.BEGIN);
        }
        this.updateInstructionWidth();
    }

    /**
     * Sets the number of stafflines that are rendered, so that they are centered properly
     * @param lineNumber
     */
    public setLineNumber(lineNumber: number): void {
        if (lineNumber !== 5) {
            if (lineNumber === 0) {
                this.stave.setNumLines(0);
                this.stave.getBottomLineY = function(): number {
                    return this.getYForLine(this.options.num_lines);
                };
            } else if (lineNumber === 1) {
                // VF.Stave.setNumLines hides all but the top line.
                // this is better
                this.stave.options.line_config = [
                    { visible: false },
                    { visible: false },
                    { visible: true }, // show middle
                    { visible: false },
                    { visible: false },
                ];
                //quick fix to see if this matters for calculation. Doesn't seem to
                this.stave.getBottomLineY = function(): number {
                    return this.getYForLine(2);
                };
                //lines (which isn't this case here)
                //this.stave.options.num_lines = parseInt(lines, 10);
            } else if (lineNumber === 2) {
                this.stave.options.line_config = [
                    { visible: false },
                    { visible: false },
                    { visible: true }, // show middle
                    { visible: true },
                    { visible: false },
                ];
                this.stave.getBottomLineY = function(): number {
                    return this.getYForLine(3);
                };
            } else if (lineNumber === 3) {
                this.stave.options.line_config = [
                    { visible: false },
                    { visible: true },
                    { visible: true }, // show middle
                    { visible: true },
                    { visible: false },
                ];
                this.stave.getBottomLineY = function(): number {
                    return this.getYForLine(2);
                };
            } else {
                this.stave.setNumLines(lineNumber);
                this.stave.getBottomLineY = function(): number {
                    return this.getYForLine(this.options.num_lines);
                };
            }
        }
    }

    /**
     * adds the given key to the begin of the measure.
     * This has to update/increase BeginInstructionsWidth.
     * @param currentKey the new valid key.
     * @param previousKey the old cancelled key. Needed to show which accidentals are not valid any more.
     * @param currentClef the valid clef. Needed to put the accidentals on the right y-positions.
     */
    public addKeyAtBegin(currentKey: KeyInstruction, previousKey: KeyInstruction, currentClef: ClefInstruction): void {
        if (!this.rules.RenderKeySignatures || !this.ShowKeySignature) {
            return;
        }
        if (this.isTabMeasure && !this.rules.TabKeySignatureRendered && !this.rules.TabKeySignatureSpacingAdded) {
            return;
            // This will ignore key signatures completely, so for non-tab-only scores, vertical x-alignment will be prevented.
            //   If we want to x-align the startX / note startX, just not rendering the modifier is not enough.
            //   For tab-only scores, this is more compact though.
        }
        if (this.parentSourceMeasure?.isReducedToMultiRest && !this.rules.MultipleRestMeasureAddKeySignature) {
            return;
        }
        if (currentClef) {
            // VexFlow places the accidentals by the stave's clef. Without a clef at its begin, the stave keeps VexFlow's default
            //   treble clef (e.g. the courtesy key in an extra measure at a system end), or the clef resetLayout() took from
            //   InitiallyActiveClef, which may predate a clef change at the end of the previous measure.
            (this.stave as any).clef = VexFlowConverter.Clef(currentClef).type;
        }
        this.stave.setKeySignature(
            VexFlowConverter.keySignature(currentKey),
            VexFlowConverter.keySignature(previousKey),
            undefined
        );
        if (this.isTabMeasure && !this.rules.TabKeySignatureRendered) {
            const modifiers: VF.StaveModifier[] = this.stave.getModifiers();
            for (const modifier of modifiers) {
                if (modifier instanceof VF.KeySignature) {
                    modifier.setStyle({ fillStyle: "#00000000"}); // transparent. requires VexflowPatch
                    // instead of not rendering the key signature, technically, we render it, but with transparent color. this helps layout / x-alignment.

                    // SVG compatibility: also set visibility="hidden".
                    //   this helps make the key invisible instead of black in some systems like apps, outside the browser. (VexFlowPatch)
                    (modifier as any).hidden = true;
                    break;
                }
            }
        }
        this.updateInstructionWidth();
    }

    /**
     * adds the given rhythm to the begin of the measure.
     * This has to update/increase BeginInstructionsWidth.
     * @param rhythm
     */
    public addRhythmAtBegin(rhythm: RhythmInstruction): void {
        if (this.isTabMeasure && !this.rules.TabTimeSignatureRendered && !this.rules.TabTimeSignatureSpacingAdded) {
            return;
            // This will ignore time signatures completely, so for non-tab-only scores, vertical x-alignment will be prevented.
            //   If we want to x-align the startX / note startX, just not rendering the modifier is not enough.
            //   For tab-only scores, this is more compact though.
        }
        const timeSig: VF.TimeSignature = VexFlowConverter.TimeSignature(rhythm);
        this.stave.addModifier(
            timeSig,
            VF.StaveModifier.Position.BEGIN
        );
        if (!this.ShowTimeSignature ||
            this.isTabMeasure && !this.rules.TabTimeSignatureRendered) {
            // extends Element is missing from class StaveModifier in DefinitelyTyped definitions, so setStyle isn't found
            timeSig.setStyle({ fillStyle: "#00000000"}); // transparent. requires VexflowPatch
            // instead of not rendering the time signature, technically, we render it, but with transparent color. this helps layout / x-alignment.

            // SVG compatibility: also set visibility="hidden".
            //   this helps make the modifier invisible instead of black in some systems like apps, outside the browser. (VexFlowPatch)
            (timeSig as any).hidden = true;
        }
        this.updateInstructionWidth();
    }

    /**
     * adds the given clef to the end of the measure.
     * This has to update/increase EndInstructionsWidth.
     * @param clef
     */
    public addClefAtEnd(clef: ClefInstruction, visible: boolean = true): void {
        if (this.isTabMeasure) {
            return; // we don't want clefs at end in tabs. See sample in #1592, measure 41
        }
        const vfclef: { type: string, size: string, annotation: string } = VexFlowConverter.Clef(clef, "small");
        if (!visible && this.stave.endClef) {
            return; // don't overwrite existing clef with invisible clef
        }
        this.stave.setEndClef(vfclef.type, vfclef.size, vfclef.annotation);
        for (const modifier of this.stave.getModifiers()) {
            if (!visible) {
                // make clef invisible in vexflow. (only rendered to correct layout and staffentry boundingbox)
                if (modifier.getCategory() === "clefs" && modifier.getPosition() === VF.StaveModifier.Position.END) {
                    if ((modifier as any).type === vfclef.type) { // any = VF.Clef
                        const transparentStyle: string = "#12345600";
                        const originalStyle: any = modifier.getStyle();
                        if (originalStyle) {
                            (modifier as any).originalStrokeStyle = originalStyle.strokeStyle;
                            (modifier as any).originalFillStyle = originalStyle.fillStyle;
                        }
                        modifier.setStyle({strokeStyle: transparentStyle, fillStyle: transparentStyle});
                    }
                }
            } else {
                // reset invisible style
                const originalStrokeStyle: any = (modifier as any).originalStrokeStyle;
                const originalFillStyle: any = (modifier as any).originalFillStyle;
                if (modifier.getStyle()) {
                    if (originalStrokeStyle && originalFillStyle) {
                        modifier.getStyle().strokeStyle = originalStrokeStyle;
                        modifier.getStyle().fillStyle = originalFillStyle;
                    } else {
                        modifier.getStyle().strokeStyle = null;
                        modifier.getStyle().fillStyle = null;
                    }
                }
            }
        }
        this.parentSourceMeasure.hasEndClef = true;
        return this.updateInstructionWidth();
    }

    /** The patched Barline.getRepeatDotsGrowthForScale() for RepeatLayoutScale, in units. 0 at scale 1. */
    public getRepeatDotsGrowth(): RepeatDotsGrowth {
        const barline: any = VF.Barline; // the patched statics aren't typed
        const growth: RepeatDotsGrowth = barline.getRepeatDotsGrowthForScale(this.RepeatLayoutScale); // in px
        return {
            forward: growth.forward / unitInPixels,
            backward: growth.backward / unitInPixels,
        };
    }

    /** The VF.Barline at the stave's begin, its first modifier. Typed any, since the patched methods aren't typed. */
    public getBeginBarline(): any {
        return (this.stave as any)?.modifiers[0]; // any = VF.Barline
    }

    /** The VF.Barline at the stave's end, its second modifier. See getBeginBarline(). */
    public getEndBarline(): any {
        return (this.stave as any)?.modifiers[1]; // any = VF.Barline
    }

    // Render initial line is whether or not to render a single bar line at the beginning (if the repeat line we are drawing is
    // offset by a clef, for ex.)
    public addMeasureLine(lineType: SystemLinesEnum, linePosition: SystemLinePosition, renderInitialLine: boolean = true): void {
        switch (linePosition) {
            case SystemLinePosition.MeasureBegin:
                switch (lineType) {
                    case SystemLinesEnum.BoldThinDots:
                        // the begin barline: the line at the staff's start only with renderInitialLine (VexFlowPatch's Barline.draw())
                        (this.stave as any).modifiers[0].renderInitialLine = renderInitialLine;
                        this.stave.setBegBarType(VF.Barline.type.REPEAT_BEGIN);
                        break;
                    default:
                        //this.stave.setBegBarType(VF.Barline.type.NONE); // not necessary, it seems
                        break;
                }
                break;
            case SystemLinePosition.MeasureEnd:
                switch (lineType) {
                    case SystemLinesEnum.DotsBoldBoldDots:
                        this.stave.setEndBarType(VF.Barline.type.REPEAT_BOTH);
                        break;
                    case SystemLinesEnum.DotsThinBold:
                        this.stave.setEndBarType(VF.Barline.type.REPEAT_END);
                        break;
                    case SystemLinesEnum.DoubleThin:
                        this.stave.setEndBarType(VF.Barline.type.DOUBLE);
                        break;
                    case SystemLinesEnum.ThinBold:
                        this.stave.setEndBarType(VF.Barline.type.END);
                        break;
                    case SystemLinesEnum.DoubleBold:
                        this.stave.setEndBarType(8); // VexFlowPatch added
                        break;
                    case SystemLinesEnum.None:
                        this.stave.setEndBarType(VF.Barline.type.NONE);
                        break;
                    // TODO: Add support for additional Barline types when VexFlow supports them
                    default:
                        break;
                }
                break;
            default:
                break;
        }
        if (this.RepeatLayoutScale > 1) {
            // lay the barline out for the grown dots. getLineWidth() already reserved their room in the measure widths.
            const barline: any = linePosition === SystemLinePosition.MeasureBegin ? this.getBeginBarline() : this.getEndBarline();
            const type: number = barline.getType();
            if (type === VF.Barline.type.REPEAT_BEGIN || type === VF.Barline.type.REPEAT_END || type === VF.Barline.type.REPEAT_BOTH) {
                barline.setRepeatLayoutScale(this.RepeatLayoutScale);
            }
        }
    }

    /**
     * Adds a measure number to the top left corner of the measure
     * This method is not used currently in favor of the calculateMeasureNumberPlacement
     * method in the MusicSheetCalculator.ts
     */
    public addMeasureNumber(): void {
        const text: string = this.MeasureNumber.toString();
        const position: number = StavePositionEnum.ABOVE;  //VF.StaveModifier.Position.ABOVE;
        this.stave.setText(text, position, {
            justification: 1,
            shift_x: 0,
            shift_y: 0,
          });
    }

    /**
     * Adds a repetition instruction (e.g. Segno, D.S. al Fine) as a VexFlow StaveRepetition to the measure's stave
     * (or as a Volta for endings).
     * @param repetitionInstruction the instruction to add
     * @returns the created VF.Repetition, or undefined if a volta (ending) was added instead
     */
    public addWordRepetition(repetitionInstruction: RepetitionInstruction): VF.Repetition {
        let instruction: number | undefined;
        let position: number = VF.StaveModifier.Position.END;
        const xShift: number = this.beginInstructionsWidth;
        switch (repetitionInstruction.type) {
          case RepetitionInstructionEnum.Segno:
            // create Segno Symbol:
            instruction = VF.Repetition.type.SEGNO_LEFT;
            position = VF.StaveModifier.Position.LEFT;
            break;
          case RepetitionInstructionEnum.Coda:
            // create Coda Symbol:
            instruction = VF.Repetition.type.CODA_LEFT;
            position = VF.StaveModifier.Position.LEFT;
            break;
          case RepetitionInstructionEnum.DaCapo:
            instruction = VF.Repetition.type.DC;
            break;
          case RepetitionInstructionEnum.DalSegno:
            instruction = VF.Repetition.type.DS;
            break;
          case RepetitionInstructionEnum.Fine:
            instruction = VF.Repetition.type.FINE;
            break;
          case RepetitionInstructionEnum.ToCoda:
            instruction = (VF.Repetition as any).type.TO_CODA;
            break;
          case RepetitionInstructionEnum.DaCapoAlFine:
            instruction = VF.Repetition.type.DC_AL_FINE;
            break;
          case RepetitionInstructionEnum.DaCapoAlCoda:
            instruction = VF.Repetition.type.DC_AL_CODA;
            break;
          case RepetitionInstructionEnum.DalSegnoAlFine:
            instruction = VF.Repetition.type.DS_AL_FINE;
            break;
          case RepetitionInstructionEnum.DalSegnoAlCoda:
            instruction = VF.Repetition.type.DS_AL_CODA;
            break;
          default:
            break;
        }
        if (instruction) {
            const repetition: VF.Repetition = new VF.Repetition(instruction, xShift, -this.rules.RepetitionSymbolsYOffset);
            VexFlowConverter.setVexFlowTextFontFamily((repetition as any).font, this.rules);
            if (repetitionInstruction.Words) {
                (repetition as any).setText(repetitionInstruction.Words); // drawn instead of the label, e.g. "D.C. senza replica"
            }
            const stafflineMeasures: GraphicalMeasure[] = this.ParentStaffLine?.Measures;
            if (!stafflineMeasures || stafflineMeasures[stafflineMeasures.length - 1] === this) {
                // only shift end instructions like Fine to the right in the last measure of the staffline,
                //   where the shifted text ends in free space. In earlier measures it would be shifted
                //   into the next measure, where it can collide e.g. with that measure's end instruction (#1689).
                (repetition as any).xShiftAsPercentOfStaveWidth = this.rules.RepetitionEndInstructionXShiftAsPercentOfStaveWidth;
            }
            this.stave.addModifier(repetition, position);
            this.vfRepetitionWords.push(repetition);
            return repetition;
        }

        this.addVolta(repetitionInstruction);
        return undefined;
    }

    protected addVolta(repetitionInstruction: RepetitionInstruction): void {
        let voltaType: number = VF.Volta.type.BEGIN;
        if (repetitionInstruction.type === RepetitionInstructionEnum.Ending) {
            switch (repetitionInstruction.alignment) {
                case AlignmentType.Begin:
                    if (this.parentSourceMeasure.endsRepetitionEnding()) {
                        voltaType = VF.Volta.type.BEGIN_END;
                    } else {
                        voltaType = VF.Volta.type.BEGIN;
                    }
                    break;
                case AlignmentType.Discontinue:
                    if (this.parentSourceMeasure.beginsRepetitionEnding()) {
                        // don't add MID volta since BEGIN was already added
                        return;
                    }
                    // similar to type End, but without the downward jog/line at the right end
                    voltaType = VF.Volta.type.MID;
                    break;
                case AlignmentType.End:
                    if (this.parentSourceMeasure.beginsRepetitionEnding()) {
                        //voltaType = VF.Volta.type.BEGIN_END;
                        // don't add BEGIN_END volta a second time:
                        return;
                    } else {
                        voltaType = VF.Volta.type.END;
                    }
                    break;
                case AlignmentType.Mid:
                    voltaType = VF.Volta.type.MID;
                    break;
                default:
                    break;
            }

            const skyBottomLineCalculator: SkyBottomLineCalculator = this.ParentStaffLine.SkyBottomLineCalculator;
            //Because of loss of accuracy when sampling (see SkyBottomLineCalculator.updateInRange), measures tend to overlap
            //This causes getSkyLineMinInRange to return an incorrect min value (one from the previous measure, which has been modified)
            //We need to offset the end of what we are measuring by a bit to prevent this, otherwise volta pairs step up
            const start: number = this.PositionAndShape.AbsolutePosition.x + this.PositionAndShape.BorderMarginLeft + 0.4;
            const end: number = Math.max(this.PositionAndShape.AbsolutePosition.x + this.PositionAndShape.BorderMarginRight, start + 0.4);
            //2 unit gap, since volta is positioned from y center it seems.
            //This prevents cases where the volta is rendered over another element
            const skylineMinForMeasure: number = skyBottomLineCalculator.getSkyLineMinInRange( start, end ) - 2;
            //-6 OSMD units is the 0 value that the volta is placed on. .1 extra so the skyline goes above the volta
            //instead of on the line itself
            let newSkylineValueForMeasure: number = -6.1 + this.rules.VoltaOffset;
            let vexFlowVoltaHeight: number = this.rules.VoltaOffset;
            //EngravingRules default offset is 2.5, can be user set.
            //2.5 gives us a good default value to work with.

            //if we calculate that the minimum skyline allowed by elements is above the default volta position, need to adjust volta up further
            if (skylineMinForMeasure < newSkylineValueForMeasure) {
                const skylineDifference: number = skylineMinForMeasure - newSkylineValueForMeasure;
                vexFlowVoltaHeight += skylineDifference;
                newSkylineValueForMeasure = skylineMinForMeasure;
            }

            let prevMeasure: VexFlowMeasure = undefined;
            //if we already have a volta in the prev measure, should match it's height, or if we are higher, it should match ours
            //find previous sibling measure that may have volta
            const currentMeasureNumber: number = this.parentSourceMeasure.MeasureNumber;
            for (let i: number = 0; i < this.ParentStaffLine.Measures.length; i++) {
                const tempMeasure: GraphicalMeasure = this.ParentStaffLine.Measures[i];
                if (!(tempMeasure instanceof VexFlowMeasure)) {
                    // can happen for MultipleRestMeasures
                    continue;
                }
                if (tempMeasure.MeasureNumber === currentMeasureNumber - 1 ||
                    tempMeasure.MeasureNumber + tempMeasure.parentSourceMeasure?.multipleRestMeasures === currentMeasureNumber) {
                    //We found the previous top measure
                    prevMeasure = tempMeasure as VexFlowMeasure;
                }
            }

            if (prevMeasure) {
                const prevStaveModifiers: VF.StaveModifier[] = prevMeasure.stave.getModifiers();
                for (let i: number = 0; i < prevStaveModifiers.length; i++) {
                    const nextStaveModifier: VF.StaveModifier = prevStaveModifiers[i];
                    if (nextStaveModifier.hasOwnProperty("volta")) {
                        const prevskyBottomLineCalculator: SkyBottomLineCalculator = prevMeasure.ParentStaffLine.SkyBottomLineCalculator;
                        const prevStart: number = prevMeasure.PositionAndShape.AbsolutePosition.x + prevMeasure.PositionAndShape.BorderMarginLeft + 0.4;
                        const prevEnd: number = Math.max(
                            prevMeasure.PositionAndShape.AbsolutePosition.x + prevMeasure.PositionAndShape.BorderMarginRight,
                            prevStart + 0.4);
                        const prevMeasureSkyline: number = prevskyBottomLineCalculator.getSkyLineMinInRange(prevStart, prevEnd);
                        //if prev skyline is higher, use it
                        if (prevMeasureSkyline <= newSkylineValueForMeasure) {
                            const skylineDifference: number = prevMeasureSkyline - newSkylineValueForMeasure;
                            vexFlowVoltaHeight += skylineDifference;
                            newSkylineValueForMeasure = prevMeasureSkyline;
                        } else { //otherwise, we are higher. Need to adjust prev
                            (nextStaveModifier as any).y_shift = vexFlowVoltaHeight * unitInPixels;
                            prevMeasure.ParentStaffLine.SkyBottomLineCalculator.updateSkyLineInRange(prevStart, prevEnd, newSkylineValueForMeasure);
                        }
                    }
                }
            }

            //convert to VF units (pixels)
            vexFlowVoltaHeight *= 10;
            // all the passes it's played on, e.g. "1, 3", unless the score gives a text for it, e.g. "1., 3." (VexFlow draws it as given)
            const label: string = repetitionInstruction.Words ?? repetitionInstruction.endingIndices.join(", ");
            this.stave.setVoltaType(voltaType, label as any, vexFlowVoltaHeight);
            const volta: VF.StaveModifier = CollectionUtil.getLastElement(this.stave.getModifiers());
            VexFlowConverter.setVexFlowTextFontFamily((volta as any).font, this.rules);
            skyBottomLineCalculator.updateSkyLineInRange(start, end, newSkylineValueForMeasure);
        }
    }

    /**
     * Sets the overall x-width of the measure.
     * @param width
     */
    public setWidth(width: number): void {
        super.setWidth(width);
        // Set the width of the VF.Stave
        this.stave.setWidth(width * unitInPixels);
        // Force the width of the Begin Instructions
        //this.stave.setNoteStartX(this.beginInstructionsWidth * UnitInPixels);
    }

    /**
     * This method is called after the StaffEntriesScaleFactor has been set.
     * Here the final x-positions of the staff entries have to be set.
     * (multiply the minimal positions with the scaling factor, considering the BeginInstructionsWidth)
     */
    public layoutSymbols(): void {
        // vexflow does the x-layout
    }

    /**
     * Draw this measure on a VexFlow CanvasContext
     * @param ctx
     */
    public draw(ctx: Vex.IRenderContext): void {
        const measureNode: SVGGElement = ctx.openGroup() as SVGGElement;
        if (measureNode) {
            measureNode.classList?.add("vf-measure");
            measureNode.id = this.getSVGGElementId();
        }
        this.svgGElement = measureNode; // undefined with the canvas backend

        // Draw stave lines
        this.stave.setContext(ctx).draw();
        if (this.MeasureRepeat) {
            this.MeasureRepeat.draw(ctx, this);
        } else {
            this.drawNotes(ctx);
        }
        ctx.closeGroup(); // close measure group

        // Draw vertical lines
        for (const connector of this.connectors) {
            ctx.openGroup("connector");
            connector.setContext(ctx).draw();
            ctx.closeGroup();
        }
        this.correctNotePositions();
    }

    /** Draws this measure's note content. */
    private drawNotes(ctx: Vex.IRenderContext): void {
        this.crossStaffTuplets = [];
        this.postFormatBeams();
        // Draw all voices
        for (const voiceID in this.vfVoices) {
            if (this.vfVoices.hasOwnProperty(voiceID)) {
                ctx.save();
                this.vfVoices[voiceID].draw(ctx, this.stave);
                ctx.restore();
                // this.vfVoices[voiceID].tickables.forEach(t => t.getBoundingBox().draw(ctx));
                // this.vfVoices[voiceID].tickables.forEach(t => t.getBoundingBox().draw(ctx));
            }
        }
        // Draw beams
        for (const voiceID in this.vfbeams) {
            if (this.vfbeams.hasOwnProperty(voiceID)) {
                for (const beam of this.vfbeams[voiceID]) {
                    beam.setContext(ctx).draw();
                }
            }
        }
        // Draw auto-generated beams from Beam.generateBeams()
        if (this.autoVfBeams) {
            for (const beam of this.autoVfBeams) {
                beam.setContext(ctx).draw();
            }
        }
        if (!this.isTabMeasure || this.rules.TupletNumbersInTabs) {
            if (this.autoTupletVfBeams) {
                for (const beam of this.autoTupletVfBeams) {
                    beam.setContext(ctx).draw();
                }
            }
            // Draw tuplets
            for (const voiceID in this.vftuplets) {
                if (this.vftuplets.hasOwnProperty(voiceID)) {
                    for (let i: number = 0; i < this.tuplets[voiceID].length; i++) {
                        const tuplet: Tuplet = this.tuplets[voiceID][i][0];
                        const vftuplet: VF.Tuplet = this.vftuplets[voiceID][i];
                        if (!vftuplet) {
                            // finalizeTuplets() makes no VexFlow tuplet for a tuplet with fewer than two notes to draw in this measure,
                            //   e.g. a cross-staff tuplet with one note in this staff, or a tuplet with invisible rests.
                            continue;
                        }
                        if (!tuplet.RenderTupletNumber ||
                            tuplet.ShowNumberNoneGivenInXml && this.rules.TupletNumberUseShowNoneXMLValue) {
                            // (vftuplet as any).numerator_glyphs_stored = [...(vftuplet as any).numerator_glyphs];
                            // (vftuplet as any).numerator_glyphs = [];
                            (vftuplet as any).RenderTupletNumber = false;
                        } else {
                            // issue with restoring glyphs (version without vexflowpatch): need to deep copy array, otherwise the reference is overwritten
                            // (vftuplet as any).numerator_glyphs = [...(vftuplet as any).numerator_glyphs_stored];
                            // (vftuplet as any).numerator_glyphs_stored = undefined;
                            (vftuplet as any).RenderTupletNumber = true;
                        }
                        if ((vftuplet as any).notes?.some((note: any) => note.beam?.isCrossStaff)) {
                            // placed from the notes' stems, which the beam across staves extends only once all staves are drawn
                            this.crossStaffTuplets.push(vftuplet);
                            continue;
                        }
                        vftuplet.setContext(ctx).draw();
                    }
                }
            }
        }

        // Draw ties
        for (const tie of this.vfTies) {
            if (tie instanceof VF.TabSlide) {
                continue; // rendered later in VexFlowMusicSheetDrawer.drawGlissandi(), when all staffline measures are rendered
            }
            tie.setContext(ctx);
            tie.draw();
            // Vexflow draws the text of a tie, e.g. "H" of a hammer-on in a TAB staff (TabTie), after the tie's SVG group:
            //   move it into the group, so that hiding or coloring the tie includes it (VexFlowGraphicalNote.setVisible(), setColor()).
            const group: Element = (tie as any).getAttribute("el"); // undefined without SVG
            if (group?.nextSibling?.nodeName === "text") {
                group.appendChild(group.nextSibling);
            }
        }
    }

    /** Makes the beams drawn by draw() extend their notes' stems now, before the notes are drawn.
     * A Vexflow beam extends its notes' stems to reach it in Beam.postFormat(), which Beam.draw() calls, i.e. after the notes
     * were drawn. But a note's modifiers are placed from its stem as the note is drawn, e.g. an ornament above a stem-up note
     * (Ornament.draw() reads note.getStem().getExtents()). So the first draw of a measure, the one that measures the skyline
     * (SkyBottomLineCalculator), drew such an ornament from the unextended stem, lower than every later draw: the skyline missed
     * the ornament as rendered, and what was placed from the skyline could cover it, e.g. a fingering in Bach's Prelude BWV 847
     * m.34 (test_ornament_fingering_beamed_stem_up_bwv847_measure34).
     */
    private postFormatBeams(): void {
        const beams: VF.Beam[] = [...(this.autoVfBeams ?? [])];
        for (const voiceID in this.vfbeams) {
            if (this.vfbeams.hasOwnProperty(voiceID)) {
                beams.push(...this.vfbeams[voiceID]);
            }
        }
        if (!this.isTabMeasure || this.rules.TupletNumbersInTabs) { // see draw()
            beams.push(...(this.autoTupletVfBeams ?? []));
        }
        for (const beam of beams) {
            if ((beam as any).postFormatted) {
                continue;
            }
            for (const note of beam.getNotes()) {
                // The beam reads the notes' y values, which only follow the stave's current position once the notes are drawn
                //   (Voice.draw() sets their stave). E.g. OptimizeExtremeLedgerBeams compares them with the stave's lines.
                note.setStave(this.stave);
            }
            beam.postFormat();
        }
    }

    /**
     * Does what draw() does to the notes besides drawing them: the beams extend their notes' stems (see postFormatBeams()),
     * and the notes are placed at their note heads (see correctNotePositions()). For the lazy reuse of a skyline
     * (SkyBottomLineCalculator.applyGeometricSkylineSideEffectsOnly()), which skips the draw of the skyline calculation:
     * the beams would extend the stems when the measure is drawn instead, at the stave's final position rather than the
     * skyline calculation's, so a few stems and beams would end a few trillionths of a pixel off where render() draws them.
     */
    public applyDrawSideEffects(): void {
        if (!this.MeasureRepeat) { // draw() draws the repeat sign instead of the notes then, see drawNotes()
            this.postFormatBeams();
        }
        this.correctNotePositions();
    }

    /**
     * Formats the voices of this measure's vertical measure, i.e. of all its staves (see VexFlowMusicSheetCalculator.formatMeasures()),
     * to the width of this measure's stave.
     * @param lastFormats For a series of formats, like the skyline calculation's (see SkyBottomLineCalculator), which formats every
     *   measure, and so each vertical measure once per staff: the last format of each vertical measure in the series.
     *   A format that would just repeat the last one of its vertical measure is skipped: it would compute the same result again
     *   (see isRepeatedFormat()). Without lastFormats, the measure is always formatted.
     */
    public format(lastFormats?: Map<SourceMeasure, IVerticalMeasureFormat>): void {
        // If this is the first stave in the vertical measure, call the format
        // method to set the width of all the voices
        if (this.formatVoices) {
            if (lastFormats && this.isRepeatedFormat(lastFormats)) {
                return;
            }
            // set the width of the voices to the current measure width:
            // (The width of the voices does not include the instructions (StaveModifiers))
            this.formatVoices((this.PositionAndShape.Size.width - this.beginInstructionsWidth - this.endInstructionsWidth) * unitInPixels, this);
        }

        // this.correctNotePositions(); // now done at the end of draw()
    }

    /**
     * Whether formatting this measure now would repeat the last format of its vertical measure in lastFormats: the same format
     * function (shared by the vertical measure's staves, unless they align rests differently) to the same width. The staves of
     * a vertical measure have the same width and aligned note start x (see Stave.formatBegModifiers()), so that's the rule,
     * and the repeated format would compute the same result, leaving the voices as they are. Otherwise, records this format
     * in lastFormats as the vertical measure's last one.
     * Never a repeat if the vertical measure has tablature: a tab note re-measures its width with the stave's current context
     * when it's drawn (TabNote.setStave()), which can change the result of the next format.
     * @param lastFormats the last format of each vertical measure in a series of formats.
     * @returns true if the format would be a repeat (and can be skipped), false if it was recorded as the last format.
     */
    private isRepeatedFormat(lastFormats: Map<SourceMeasure, IVerticalMeasureFormat>): boolean {
        const sourceMeasure: SourceMeasure = this.parentSourceMeasure;
        if (!sourceMeasure || sourceMeasure.VerticalMeasureList.some(measure => measure?.isTabMeasure)) {
            return false;
        }
        const stave: VF.Stave = this.getVFStave();
        const justifyWidth: number = stave.getNoteEndX() - stave.getNoteStartX() - 10; // the width VF.Formatter.formatToStave() formats to
        const lastFormat: IVerticalMeasureFormat = lastFormats.get(sourceMeasure);
        if (lastFormat?.formatVoices === this.formatVoices && lastFormat.justifyWidth === justifyWidth) {
            return true;
        }
        lastFormats.set(sourceMeasure, {formatVoices: this.formatVoices, justifyWidth: justifyWidth});
        return false;
    }

    /**
     * Places each note at the height of its drawn note head, relative to its voice entry, e.g. where a click finds it
     * (GraphicalMusicSheet.GetNearestNote()). A voice entry is at the top of its Vexflow note's bounding box (see
     * VexFlowVoiceEntry.applyBordersFromVexflow()), e.g. the stem tip of a note with its stem up, and stems differ in length:
     * the stems of grace notes and cue notes are shorter, those of 32nd notes longer.
     * A note's x: see VexFlowStaffEntry.calculateXPosition(). Called at the end of draw() (note.setIndex() needs to have been called).
     */
    public correctNotePositions(): void {
        if (this.isTabMeasure) {
            this.correctTabNotePositions();
            return; // TAB notes are on their strings
        }
        this.updateBeamedVoiceEntryBorders(); // before placing the notes relative to their voice entries
        // The note heads' y relative to the top line (the measure's y), from their lines on the stave: the y they got when drawn
        //   might be from another position of the stave, e.g. SkyBottomLineCalculator moves it, and can call this without drawing.
        const staveTopY: number = this.stave.getYForLine(0);
        // Iterate this measure's own staff entries. Going through
        // Voice.VoiceEntries instead would walk every entry that voice has in
        // the whole score, from a method that runs once per measure, so each
        // measure would re-position every note in the piece (quadratic in
        // measure count, and every pass after the first writes the same value).
        for (const gse of this.staffEntries) {
            for (const gve of gse.graphicalVoiceEntries) {
                const voiceEntryY: number = gse.PositionAndShape.RelativePosition.y + gve.PositionAndShape.RelativePosition.y;
                for (const graphicalNote of gve.notes) {
                    const gNote: VexFlowGraphicalNote = graphicalNote as VexFlowGraphicalNote;
                    if (gNote.sourceNote.isRest()) {
                        continue;
                        // rest positions are already fine.
                        // Doing the below for rests messes up the y-position calculation / bbox for non-rest note for some reason.
                        //   they were not in the voice's voice entries until #1612, so it didn't matter.
                    }
                    if (!gNote.vfnote) { // can happen were invisible, then multi rest measure. TODO fix multi rest measure not removed
                        continue;
                    }
                    // Note: grace notes are now included here (reached via the measure's graphical
                    // staff entries), unlike the old Voice.VoiceEntries walk that skipped them.
                    const noteHead: any = (gNote.vfnote[0] as any).note_heads?.[gNote.vfnoteIndex];
                    if (!noteHead) {
                        continue;
                    }
                    const noteHeadY: number = (this.stave.getYForNote(noteHead.getLine()) - staveTopY) / unitInPixels;
                    gNote.PositionAndShape.RelativePosition.y = noteHeadY - voiceEntryY;
                }
            }
        }
    }

    /**
     * Gives the voice entries of beamed notes the vertical borders of their stems as drawn, i.e. reaching the beam.
     * A voice entry gets its bounding box from its Vexflow note in VexFlowStaffEntry.calculateXPosition()
     * (VexFlowVoiceEntry.applyBordersFromVexflow()), before the beams extend their notes' stems to reach them
     * (postFormatBeams(), in draw() or applyDrawSideEffects()). So a beamed note's voice entry ended at its unextended stem tip,
     * short of the beam, and a slur on the stem side, which starts and ends at the voice entry's border
     * (GraphicalSlur.calculateStartAndEnd()), started on the stem under the beam and crossed the beam and what is above it,
     * e.g. a fingering (test_slur_above_beamed_stem_up_fingering_traumerei_measure3).
     */
    private updateBeamedVoiceEntryBorders(): void {
        const staveTopY: number = this.stave.getYForLine(0); // the notes are on the stave where it is now, see correctNotePositions()
        for (const gse of this.staffEntries) {
            for (const gve of gse.graphicalVoiceEntries as VexFlowVoiceEntry[]) {
                const vfStaveNote: any = gve.vfStaveNote;
                if (!vfStaveNote?.beam || !vfStaveNote.preFormatted || !vfStaveNote.getNoteHeadBeginX || gve.notes[0]?.sourceNote.isRest()) {
                    continue; // (like applyBordersFromVexflow(), not for a TabNote, and rest positions are already fine, see below)
                }
                gve.applyVerticalBordersFromVexflow(vfStaveNote.getBoundingBox(), staveTopY);
            }
        }
    }

    /**
     * Places each note of this TAB measure on its string, where its fret number is drawn.
     * The voice entry is placed on the string of its last note, and its notes relative to it, at its x (the right end of the widest
     * fret number, see VexFlowStaffEntry.calculateXPosition()). The voice entry's bounding box spans its notes, e.g. all strings of a chord.
     */
    private correctTabNotePositions(): void {
        const stringY: (note: GraphicalNote) => number = (note: GraphicalNote): number =>
            ((note.sourceNote as TabNote).DisplayedStringNumberTab - 1) * this.rules.TabStaffInterlineHeightForBboxes;
        // Measure-scoped, same reasoning as in correctNotePositions(): iterating Voice.VoiceEntries would walk every entry
        //   that voice has in the whole score, from a method that runs once per measure (quadratic in measure count).
        for (const gse of this.staffEntries) {
            for (const gve of gse.graphicalVoiceEntries) {
                // rests and invalid tab notes (without string) keep their positions
                const notesOnStrings: GraphicalNote[] = gve.notes.filter((note: GraphicalNote) => (note.sourceNote as TabNote).DisplayedStringNumberTab >= 0);
                if (notesOnStrings.length === 0) {
                    continue;
                }
                const entryY: number = stringY(notesOnStrings[notesOnStrings.length - 1]);
                gve.PositionAndShape.RelativePosition.y = entryY;
                for (const note of notesOnStrings) {
                    note.PositionAndShape.RelativePosition.y = stringY(note) - entryY;
                }
                // The box now, not only in BoundingBox.calculateTopBottomBorders() at the end of the layout: slurs are placed before that
                //   (GraphicalSlur.calculateStartAndEnd()), and a slur on a chord would get this box only on the next render.
                gve.PositionAndShape.calculateBoundingBox();
            }
        }
    }

    /**
     * Returns all the voices that are present in this measure
     */
    public getVoicesWithinMeasure(): Voice[] {
        const voices: Voice[] = [];
        for (const gse of this.staffEntries) {
           for (const gve of gse.graphicalVoiceEntries) {
                if (voices.indexOf(gve.parentVoiceEntry.ParentVoice) === -1) {
                    voices.push(gve.parentVoiceEntry.ParentVoice);
                }
            }
        }
        return voices;
    }

    /**
     * Returns all the graphicalVoiceEntries of a given Voice.
     * @param voice the voice for which the graphicalVoiceEntries shall be returned.
     */
    public getGraphicalVoiceEntriesPerVoice(voice: Voice): GraphicalVoiceEntry[] {
        const voiceEntries: GraphicalVoiceEntry[] = [];
        for (const gse of this.staffEntries) {
           for (const gve of gse.graphicalVoiceEntries) {
                if (gve.parentVoiceEntry.ParentVoice === voice) {
                    voiceEntries.push(gve);
                }
            }
        }
        return voiceEntries;
    }

    /**
     * Finds the gaps between the existing notes within a measure.
     * Problem here is, that the graphicalVoiceEntry does not exist yet and
     * that Tied notes are not present in the normal voiceEntries.
     * To handle this, calculation with absolute timestamps is needed.
     * And the graphical notes have to be analysed directly (and not the voiceEntries, as it actually should be -> needs refactoring)
     * @param voice the voice for which the ghost notes shall be searched.
     */
    protected getRestFilledVexFlowStaveNotesPerVoice(voice: Voice): GraphicalVoiceEntry[] {
        let latestVoiceTimestamp: Fraction;
        let gvEntries: GraphicalVoiceEntry[] = this.getGraphicalVoiceEntriesPerVoice(voice);
        for (let idx: number = 0; idx < gvEntries.length; idx++) {
            const gve: GraphicalVoiceEntry = gvEntries[idx];
            if (gve.parentVoiceEntry?.IsGrace && !(gve as VexFlowVoiceEntry).isStandAloneGrace) {
                // Grace notes attached before or after a main note take no time of their own,
                // including a GraceNoteGroup attached to a main note of another voice.
                continue;
            }
            if ((gve as VexFlowVoiceEntry).isStandAloneGrace) {
                // stand-alone grace notes are tickables of their voice at their time. Those at one time take their vexflow ticks
                //   one after the other, fitted into the time until the next entry of the voice (or the measure end): so the voice
                //   is as long as the measure, and a later note of the voice stays aligned with the other voices.
                const graceStart: Fraction = gve.notes[0].sourceNote.getAbsoluteTimestamp();
                const voiceEnd: Fraction = latestVoiceTimestamp ?? this.parentSourceMeasure.AbsoluteTimestamp;
                const gapBeforeGrace: Fraction = Fraction.minus(graceStart, voiceEnd);
                if (gapBeforeGrace.RealValue > 0) {
                    const ghostGves: VexFlowVoiceEntry[] = this.createGhostGves(gapBeforeGrace);
                    gvEntries.splice(idx, 0, ...ghostGves);
                    idx += ghostGves.length;
                }
                let lastGraceIndex: number = idx;
                while ((gvEntries[lastGraceIndex + 1] as VexFlowVoiceEntry)?.isStandAloneGrace &&
                    gvEntries[lastGraceIndex + 1].notes[0].sourceNote.getAbsoluteTimestamp().Equals(graceStart)) {
                    lastGraceIndex++;
                }
                const nextEntry: GraphicalVoiceEntry = gvEntries.slice(lastGraceIndex + 1).find(
                    (entry: GraphicalVoiceEntry) => !entry.parentVoiceEntry?.GraceAfterMainNote);
                const graceTime: Fraction = Fraction.max(graceStart, voiceEnd);
                let nextTime: Fraction = nextEntry ? nextEntry.notes[0].sourceNote.getAbsoluteTimestamp() :
                    Fraction.plus(this.parentSourceMeasure.AbsoluteTimestamp, this.parentSourceMeasure.Duration);
                const tickables: VF.Tickable[] = gvEntries.slice(idx, lastGraceIndex + 1).map(
                    (grace: GraphicalVoiceEntry) => (grace as VexFlowVoiceEntry).vfStaveNote);
                if (this.isTabMeasure && nextEntry?.notes[0].sourceNote.isRest() && nextTime.Equals(graceTime)) {
                    // A TAB rest is invisible and cannot carry a GraceNoteGroup. Fit the grace notes and its ghost notes
                    // into the rest's time, so drawing the grace notes before the rest doesn't delay the following notes.
                    tickables.push(...(nextEntry as VexFlowVoiceEntry).vfGhostNotes);
                    nextTime = Fraction.plus(nextTime, nextEntry.notes[0].sourceNote.Length);
                }
                const graceTicks: VF.Fraction = this.fitTicks(tickables, Fraction.minus(nextTime, graceTime));
                latestVoiceTimestamp = Fraction.plus(graceTime, new Fraction(graceTicks.numerator, graceTicks.denominator * VF.RESOLUTION));
                idx = lastGraceIndex;
                continue;
            }
            const gNotesStartTimestamp: Fraction = gve.notes[0].sourceNote.getAbsoluteTimestamp();
            // find the voiceEntry end timestamp:
            let gNotesEndTimestamp: Fraction = new Fraction();
            for (const graphicalNote of gve.notes) {
                const noteEnd: Fraction  = Fraction.plus(graphicalNote.sourceNote.getAbsoluteTimestamp(), graphicalNote.sourceNote.Length);
                if (gNotesEndTimestamp.lt(noteEnd)) {
                    gNotesEndTimestamp = noteEnd;
                }
            }

            // check if this voice has just been found the first time:
            if (!latestVoiceTimestamp) {
                // if this voice is new, check for a gap from measure start to the start of the current voice entry:
                const gapFromMeasureStart: Fraction = Fraction.minus(gNotesStartTimestamp, this.parentSourceMeasure.AbsoluteTimestamp);
                if (gapFromMeasureStart.RealValue > 0) {
                    log.trace(`Ghost Found at start (measure ${this.MeasureNumber})`); // happens too often for valid measures to be logged to debug
                    const ghostGves: GraphicalVoiceEntry[] = this.createGhostGves(gapFromMeasureStart);
                    gvEntries.splice(0, 0, ...ghostGves);
                    idx += ghostGves.length;
                }
            } else {
                // get the length of the empty space between notes:
                const inBetweenLength: Fraction = Fraction.minus(gNotesStartTimestamp, latestVoiceTimestamp);

                if (inBetweenLength.RealValue > 0) {
                    log.trace(`Ghost Found in between (measure ${this.MeasureNumber})`); // happens too often for valid measures to be logged to debug
                    const ghostGves: VexFlowVoiceEntry[] = this.createGhostGves(inBetweenLength);
                    // add elements before current element:
                    gvEntries.splice(idx, 0, ...ghostGves);
                    // and increase index, as we added elements:
                    idx += ghostGves.length;
                }
            }

            // finally set the latest timestamp of this voice to the end timestamp of the longest note in the current voiceEntry:
            latestVoiceTimestamp = gNotesEndTimestamp;
        }

        const measureEndTimestamp: Fraction = Fraction.plus(this.parentSourceMeasure.AbsoluteTimestamp, this.parentSourceMeasure.Duration);
        if (!latestVoiceTimestamp) {
            // A voice containing only attached grace notes has no entry that takes time
            // (e.g. cross-staff grace notes in Debussy_Mandoline): fill from the measure start.
            latestVoiceTimestamp = this.parentSourceMeasure.AbsoluteTimestamp;
        }
        const restLength: Fraction = Fraction.minus(measureEndTimestamp, latestVoiceTimestamp);
        if (restLength.RealValue > 0) {
            // fill the gap with a rest ghost note
            // starting from lastFraction
            // with length restLength:
            log.trace(`Ghost Found at end (measure ${this.MeasureNumber})`); // happens too often for valid measures to be logged to debug
            const ghostGves: VexFlowVoiceEntry[] = this.createGhostGves(restLength);
            gvEntries = gvEntries.concat(ghostGves);
        }
        return gvEntries;
    }

    /**
     * Reduces the vexflow ticks of the given tickables in proportion if they don't fit into the available time,
     * unless there is no time available.
     * @returns the ticks the tickables take together
     */
    private fitTicks(tickables: VF.Tickable[], availableTime: Fraction): VF.Fraction {
        const ticks: VF.Fraction = new VF.Fraction(0, 1);
        for (const tickable of tickables) {
            if (tickable.getTicks().denominator === 0) {
                tickable.getTicks().denominator = 1; // see graphicalMeasureCreatedCalculations() (#1073)
            }
            ticks.add(tickable.getTicks().numerator, tickable.getTicks().denominator).simplify();
        }
        const availableTicks: VF.Fraction =
            new VF.Fraction(availableTime.GetExpandedNumerator() * VF.RESOLUTION, availableTime.Denominator).simplify();
        if (availableTicks.value() <= 0 || ticks.value() <= availableTicks.value()) {
            return ticks;
        }
        for (const tickable of tickables) {
            // its ticks * available ticks / ticks of all the tickables
            tickable.getTicks().multiply(availableTicks.numerator * ticks.denominator, availableTicks.denominator * ticks.numerator).simplify();
        }
        return availableTicks;
    }

    private createGhostGves(duration: Fraction): VexFlowVoiceEntry[] {
        const vfghosts: VF.GhostNote[] = VexFlowConverter.GhostNotes(duration);
        const ghostGves: VexFlowVoiceEntry[] = [];
        for (const vfghost of vfghosts) {
            const ghostGve: VexFlowVoiceEntry = new VexFlowVoiceEntry(undefined, undefined, this.rules);
            ghostGve.vfStaveNote = vfghost;
            ghostGves.push(ghostGve);
        }
        return ghostGves;
    }

    /**
     * Add a note to a beam
     * @param graphicalNote
     * @param beam
     */
    public handleBeam(graphicalNote: GraphicalNote, beam: Beam): void {
        const voiceID: number = graphicalNote.sourceNote.ParentVoiceEntry.ParentVoice.VoiceId;
        let beams: [Beam, VexFlowVoiceEntry[]][] = this.beams[voiceID];
        if (!beams) {
            beams = this.beams[voiceID] = [];
        }
        let data: [Beam, VexFlowVoiceEntry[]];
        for (const mybeam of beams) {
            if (mybeam[0] === beam) {
                data = mybeam;
            }
        }
        if (!data) {
            data = [beam, []];
            beams.push(data);
        }
        const parent: VexFlowVoiceEntry = graphicalNote.parentVoiceEntry as VexFlowVoiceEntry;
        if (data[1].indexOf(parent) < 0) {
            data[1].push(parent);
        }
    }

    public handleTuplet(graphicalNote: GraphicalNote, tuplet: Tuplet): void {
        const voiceID: number = graphicalNote.sourceNote.ParentVoiceEntry.ParentVoice.VoiceId;
        // use the passed tuplet (a note can belong to multiple nested tuplets); previously this was overridden
        // with the note's single NoteTuplet, which collapsed nested tuplets onto only their innermost tuplet.
        let tuplets: [Tuplet, VexFlowVoiceEntry[]][] = this.tuplets[voiceID];
        if (!tuplets) {
            tuplets = this.tuplets[voiceID] = [];
        }
        let currentTupletBuilder: [Tuplet, VexFlowVoiceEntry[]];
        for (const t of tuplets) {
            if (t[0] === tuplet) {
                currentTupletBuilder = t;
            }
        }
        if (!currentTupletBuilder) {
            currentTupletBuilder = [tuplet, []];
            tuplets.push(currentTupletBuilder);
        }
        const parent: VexFlowVoiceEntry = graphicalNote.parentVoiceEntry as VexFlowVoiceEntry;
        if (currentTupletBuilder[1].indexOf(parent) < 0) {
            currentTupletBuilder[1].push(parent);
        }
    }

    /**
     * Complete the creation of VexFlow Beams in this measure
     */
    public finalizeBeams(): void {
        // The following line resets the created Vex.Flow Beams and
        // created them brand new. Is this needed? And more importantly,
        // should the old beams be removed manually by the notes?
        this.vfbeams = {};
        this.crossStaffBeams = [];
        this.crossStaffBeamRooms.clear();
        if (this.isTabMeasure && !this.rules.TabBeamsRendered) {
            return; // fixes tab beams rendered in test_slide_glissando when TabBeamsRendered = false
        }
        const beamedNotes: StaveNote[] = []; // already beamed notes, will be ignored by this.autoBeamNotes()
        for (const voiceID in this.beams) {
            if (this.beams.hasOwnProperty(voiceID)) {
                let vfbeams: VF.Beam[] = this.vfbeams[voiceID];
                if (!vfbeams) {
                    vfbeams = this.vfbeams[voiceID] = [];
                }
                for (const beam of this.beams[voiceID]) {
                    let beamHasQuarterNoteOrLonger: boolean = false;
                    for (const note of beam[0].Notes) {
                        if (note.Length.RealValue >= new Fraction(1, 4).RealValue
                            // check whether the note has a TypeLength that's also not suitable for a beam (bigger than an eighth)
                            && (!note.TypeLength || note.TypeLength.RealValue > 0.125)) {
                            beamHasQuarterNoteOrLonger = true;
                            break;
                        }
                    }
                    if (beamHasQuarterNoteOrLonger) {
                        log.debug("Beam between notes >= quarter, likely a tremolo between two notes. Not creating a beam." +
                            " (tremolo strokes are drawn in VexFlowMusicSheetDrawer.drawTremolosBetweenNotes instead)");
                        continue;
                    }

                    const notes: VF.StaveNote[] = [];
                    const psBeam: Beam = beam[0];
                    const voiceEntries: VexFlowVoiceEntry[] = beam[1];

                    // a beam across staves: one beam with the notes of all its staves, created by the measure of its last staff
                    if (this.isCrossStaffBeam(psBeam)) {
                        if (this.ParentStaff !== VexFlowMeasure.getLastStaff(psBeam)) {
                            // the measure of the last staff beams these notes. It's created after this one, when the notes of all
                            //   staves exist, so it beams them before the measures' widths are calculated (calculateMeasureXLayout()).
                            beamedNotes.push(...voiceEntries.map((entry: VexFlowVoiceEntry) => entry.vfStaveNote as StaveNote).filter(note => note));
                            continue;
                        }
                        const crossStaffNotes: VF.StaveNote[] = this.getCrossStaffBeamNotes(psBeam);
                        if (crossStaffNotes) {
                            beamedNotes.push(...crossStaffNotes);
                            const vfBeam: VF.Beam = new VF.Beam(crossStaffNotes, false);
                            this.scaleBeam(vfBeam, this.getCrossStaffBeamScale(psBeam));
                            if (psBeam.SecondaryBreakIndices?.length > 0) {
                                vfBeam.breakSecondaryAt(psBeam.SecondaryBreakIndices);
                            }
                            if (VexFlowMeasure.hasStemsBothWays(crossStaffNotes)) {
                                this.placeBeamBetweenStems(vfBeam);
                            }
                            (vfBeam as any).isCrossStaff = true; // (see drawNotes())
                            this.crossStaffBeams.push([psBeam, vfBeam]);
                            continue;
                        } // else (a note of another staff isn't drawn) a beam of this staff's notes, as below
                    }

                    let autoStemBeam: boolean = true;
                    for (const gve of voiceEntries) {
                        if (gve.parentVoiceEntry.ParentVoice === psBeam.Notes[0].ParentVoiceEntry.ParentVoice) {
                            autoStemBeam = gve.parentVoiceEntry.WantedStemDirection === StemDirectionType.Undefined;
                            // if (psBeam.Notes[0].NoteTuplet) {
                            //     autoStemBeam = true;
                            //     // this fix seemed temporarily necessary for tuplets with beams, see test_drum_tublet_beams
                            //     break;
                            // }
                        }
                    }

                    let isGraceBeam: boolean = false;
                    let beamColor: string;
                    const stemColors: string[] = [];
                    for (const entry of voiceEntries) {
                        const note: VF.StaveNote = entry.vfStaveNote as StaveNote;
                        if (note) {
                          notes.push(note);
                          beamedNotes.push(note);
                        }
                        if (entry.parentVoiceEntry.IsGrace) {
                            isGraceBeam = true;
                        }
                        if (entry.parentVoiceEntry.StemColor && this.rules.ColoringEnabled) {
                            stemColors.push(entry.parentVoiceEntry.StemColor);
                        }
                    }
                    if (notes.length > 1) {
                        const vfBeam: VF.Beam = new VF.Beam(notes, autoStemBeam);
                        this.scaleBeam(vfBeam);
                        if (psBeam.SecondaryBreakIndices?.length > 0) {
                            vfBeam.breakSecondaryAt(psBeam.SecondaryBreakIndices);
                        }
                        if (isGraceBeam) {
                            // smaller beam, as in Vexflow.GraceNoteGroup.beamNotes()
                            const staffScale: number = this.getStaffScale(this.rules);
                            (<any>vfBeam).render_options.beam_width = 3 * staffScale;
                            (<any>vfBeam).render_options.partial_beam_length = 4 * staffScale;
                        }
                        // the color of the stems (ColorBeams), e.g. the noteheads' color with ColorStemsLikeNoteheads: set by
                        //   VexFlowVoiceEntry.color() earlier in this render, before formatMeasures() calls this
                        if (stemColors.length >= 2 && this.rules.ColorBeams) {
                            beamColor = stemColors[0];
                            for (const stemColor of stemColors) {
                                if (stemColor !== beamColor) {
                                    beamColor = undefined;
                                    break;
                                }
                            }
                            vfBeam.setStyle({ fillStyle: beamColor, strokeStyle: beamColor });
                        }
                        // a beam of hidden notes drawn with RenderHiddenNotes, in their color (see VexFlowVoiceEntry.color())
                        const hiddenNotesColor: string = this.rules.HiddenNotesColor;
                        if (hiddenNotesColor && this.rules.ColoringEnabled && this.rules.ColorBeams &&
                            voiceEntries.every((entry: VexFlowVoiceEntry): boolean => entry.drawsOnlyHiddenNotes())) {
                            vfBeam.setStyle({ fillStyle: hiddenNotesColor, strokeStyle: hiddenNotesColor });
                        }
                        this.applyFlatBeams(vfBeam);
                        this.applyLedgerLineEngravingRule(vfBeam);
                        vfbeams.push(vfBeam);
                    } else {
                        log.debug("Warning! Beam with no notes!");
                    }
                }
            }
        }
        if (this.rules.AutoBeamNotes) {
            this.autoBeamNotes(beamedNotes); // try to autobeam notes except those that are already beamed (beamedNotes).
        }
    }

    /**
     * Whether a beam is drawn as one beam across staves (RenderCrossStaffBeams), e.g. a piano run from the left hand's staff to
     * the right hand's: its notes are in more than one staff, all in one measure, and not grace notes. Else each staff draws a
     * beam of its own notes. Decided from the notes, not from their Vexflow notes, which the measures create one after another.
     */
    private isCrossStaffBeam(beam: Beam): boolean {
        const sourceNotes: Note[] = beam.Notes;
        return this.rules.RenderCrossStaffBeams && sourceNotes.length >= 2 &&
            sourceNotes.some((note: Note) => note.ParentStaff !== sourceNotes[0].ParentStaff) &&
            sourceNotes.every((note: Note) => note.SourceMeasure === sourceNotes[0].SourceMeasure && !note.IsGraceNote);
    }

    /** The last of the staves a beam's notes are in (the lowest in the system), whose measure creates a beam across staves. */
    private static getLastStaff(beam: Beam): Staff {
        return beam.Notes.reduce((last: Staff, note: Note) =>
            !last || note.ParentStaff.idInMusicSheet > last.idInMusicSheet ? note.ParentStaff : last, undefined);
    }

    /**
     * The Vexflow notes of a beam across staves (see isCrossStaffBeam()), in their order, or undefined if one of them isn't
     * created (yet).
     */
    private getCrossStaffBeamNotes(beam: Beam): VF.StaveNote[] {
        const notes: VF.StaveNote[] = [];
        for (const sourceNote of beam.Notes) {
            const graphicalNote: VexFlowGraphicalNote = this.rules.GNote(sourceNote) as VexFlowGraphicalNote;
            const vfNote: VF.StaveNote = graphicalNote?.vfnote?.[0] as VF.StaveNote;
            if (!vfNote || vfNote.getCategory() !== "stavenotes") {
                return undefined;
            }
            if (!notes.includes(vfNote)) { // (a chord's notes share one StaveNote)
                notes.push(vfNote);
            }
        }
        return notes.length >= 2 ? notes : undefined;
    }

    /** The largest staff scale of a cross-staff beam's notes, so that a beam to a small staff keeps the normal thickness.
     *  Each note's scale is that of its drawn measure, which can be a staff scale variant.
     */
    private getCrossStaffBeamScale(beam: Beam): number {
        return Math.max(...beam.Notes.map((note: Note): number =>
            this.rules.GNote(note)?.parentVoiceEntry?.parentStaffEntry?.parentMeasure?.getStaffScale(this.rules) ?? 1));
    }

    /** Whether the notes have stems pointing both ways, e.g. down from the upper staff and up from the lower one. */
    private static hasStemsBothWays(notes: VF.StemmableNote[]): boolean {
        const stemmed: VF.StemmableNote[] = notes.filter((note: VF.StemmableNote) => note.hasStem());
        return stemmed.some((note: VF.StemmableNote) => note.getStemDirection() !== stemmed[0].getStemDirection());
    }

    /** The height of a beam's lines, the primary beam and those of shorter notes stacked on it (see Beam.drawBeamLines()), in
     *  pixels. */
    private static getBeamStackHeight(beam: VF.Beam): number {
        const beamWidth: number = (beam as any).render_options.beam_width;
        return beamWidth + ((beam as any).getBeamCount() - 1) * 1.5 * beamWidth;
    }

    /**
     * Lays out a beam whose notes have stems pointing both ways (e.g. down from the upper staff and up from the lower one) between
     * them, flat: midway between the default stem tips of the two sides, if nothing was placed between the staves where the beam
     * is (see CrossStaffBeamRoom.isFree()). Else CrossStaffBeamMinStemLength below the lowest note head of the stems pointing
     * down, where reserveCrossStaffBeamSpace() reserved its room below the upper staff, so that what was placed below it, e.g. a
     * dynamic, is below the beam. At least CrossStaffBeamMinStemLength from the nearest note head on each side to the nearest beam.
     * The stems pointing up end at the beam nearest to the notes below it, the primary beam, and the beams of shorter notes
     * stack under it; the stems pointing down reach through all of them. (VexFlow's Beam lays out a beam on one side of all its
     * notes.)
     */
    private placeBeamBetweenStems(beam: VF.Beam): void {
        const vfBeam: any = beam;
        const rules: EngravingRules = this.rules;
        const rooms: Map<VF.Beam, CrossStaffBeamRoom> = this.crossStaffBeamRooms;
        vfBeam.stem_direction = VF.Stem.UP; // the beams stack downward from the primary beam's y (see Beam.drawBeamLines())
        let beamY: number;
        vfBeam.calculateSlope = function(): void {
            const stackHeight: number = VexFlowMeasure.getBeamStackHeight(this);
            const minStemLength: number = rules.CrossStaffBeamMinStemLength * unitInPixels;
            // the stem tips at the stems' default length (getStemExtents().topY is the tip), and the note heads nearest to the beam
            let lowestDownTip: number = -Infinity;
            let highestUpTip: number = Infinity;
            let lowestDownHead: number = -Infinity;
            let highestUpHead: number = Infinity;
            for (const note of this.notes) {
                if (!note.hasStem()) {
                    continue;
                }
                const tip: number = note.getStemExtents().topY;
                if (note.getStemDirection() === VF.Stem.UP) {
                    highestUpTip = Math.min(highestUpTip, tip);
                    highestUpHead = Math.min(highestUpHead, ...note.getYs());
                } else {
                    lowestDownTip = Math.max(lowestDownTip, tip);
                    lowestDownHead = Math.max(lowestDownHead, ...note.getYs());
                }
            }
            const highest: number = lowestDownHead + minStemLength; // the primary beam's highest y, below the notes above
            const lowest: number = highestUpHead - minStemLength - stackHeight; // its lowest, above the notes below
            // (the staves are kept far enough apart for both, see reserveCrossStaffBeamSpace())
            if (highest > lowest) {
                beamY = (highest + lowest) / 2;
            } else if (rooms.get(this)?.isFree()) {
                const midway: number = (lowestDownTip - stackHeight + highestUpTip) / 2;
                beamY = Math.min(Math.max(midway, highest), lowest);
            } else {
                beamY = highest;
            }
            this.slope = 0;
            this.y_shift = 0;
        };
        vfBeam.calculateFlatSlope = vfBeam.calculateSlope;
        vfBeam.getBeamYToDraw = (): number => beamY;
        vfBeam.applyStemExtensions = function(): void {
            const stackHeight: number = VexFlowMeasure.getBeamStackHeight(this);
            for (const note of this.notes) {
                if (!note.hasStem()) {
                    continue;
                }
                const tip: number = note.getStemExtents().topY;
                const extension: number = note.getStemDirection() === VF.Stem.UP ? tip - beamY : beamY + stackHeight - tip;
                note.getStem().setExtension(note.getStem().getExtension() + extension);
                note.getStem().renderHeightAdjustment = -(VF.Stem as any).WIDTH / 2;
            }
        };
    }

    /**
     * Reserves the room of the beams across staves in the sky and bottom lines, which don't have these beams and their stems:
     * they are drawn after all staves (see drawCrossStaffBeams()). Called after the sky and bottom lines are calculated, before
     * what is placed from them, e.g. dynamics and wedges, and before the staff distances are calculated from them.
     * - Stems pointing both ways (see placeBeamBetweenStems()): the beam with CrossStaffBeamMinStemLength above it below the
     *   upper staff's notes with stems down, where the beam is drawn, and CrossStaffBeamMinStemLength above the lower staff's
     *   notes with stems up. So what is placed below the upper staff goes below the beam, and the staves are kept far enough
     *   apart for the beam and the minimum stem length.
     * - Stems all pointing one way: the beam at the stems' default length beyond the notes of the staff on that side, where VexFlow
     *   lays it out (about: VexFlow slopes it), as a beam of one staff is in that staff's sky or bottom line.
     */
    public reserveCrossStaffBeamSpace(): void {
        const staffLines: StaffLine[] = this.ParentStaffLine?.ParentMusicSystem?.StaffLines ?? [];
        for (const [beam, vfBeam] of this.crossStaffBeams) {
            // for each note with a stem: its staffline, x and the y of its head nearest to the beam (relative to the staffline)
            const placed: {staffLine: StaffLine, x: number, headY: number, up: boolean}[] = [];
            for (const sourceNote of beam.Notes) {
                const graphicalNote: VexFlowGraphicalNote = this.rules.GNote(sourceNote) as VexFlowGraphicalNote;
                const vfNote: VF.StaveNote = graphicalNote?.vfnote?.[0] as VF.StaveNote;
                const staffEntry: GraphicalStaffEntry = graphicalNote?.parentVoiceEntry.parentStaffEntry;
                if (!vfNote?.hasStem() || !staffEntry || staffLines.indexOf(staffEntry.parentMeasure.ParentStaffLine) < 0) {
                    continue;
                }
                const up: boolean = vfNote.getStemDirection() === VF.Stem.UP;
                // a key's line counts from the ledger line below the staff (0) in staff spaces, so its y is 5 - line
                //   (see Stave.getYForNote())
                const headYs: number[] = vfNote.getKeyProps().map((props: any) => 5 - props.line);
                placed.push({
                    staffLine: staffEntry.parentMeasure.ParentStaffLine,
                    x: staffEntry.PositionAndShape.RelativePosition.x + staffEntry.parentMeasure.PositionAndShape.RelativePosition.x,
                    headY: up ? Math.min(...headYs) : Math.max(...headYs),
                    up: up
                });
            }
            if (placed.length < 2) {
                continue;
            }
            const indices: number[] = placed.map(note => staffLines.indexOf(note.staffLine));
            const upperLine: StaffLine = staffLines[Math.min(...indices)];
            const lowerLine: StaffLine = staffLines[Math.max(...indices)];
            // from the first stem to the last (a staff entry's x is about the middle of its note heads), with a margin
            const start: number = Math.min(...placed.map(note => note.x)) - 1;
            const end: number = Math.max(...placed.map(note => note.x)) + 1;
            const stackHeight: number = VexFlowMeasure.getBeamStackHeight(vfBeam) / unitInPixels;
            if (VexFlowMeasure.hasStemsBothWays(vfBeam.getNotes() as VF.StemmableNote[])) {
                if (upperLine === lowerLine) {
                    continue;
                }
                const minStemLength: number = this.rules.CrossStaffBeamMinStemLength;
                const downAbove: number[] = placed.filter(note => note.staffLine === upperLine && !note.up)
                    .map(note => note.headY + minStemLength + stackHeight);
                const upBelow: number[] = placed.filter(note => note.staffLine === lowerLine && note.up).map(note => note.headY - minStemLength);
                if (downAbove.length > 0 && upBelow.length > 0) {
                    VexFlowMeasure.reserveBottomLine(upperLine, start, end, downAbove);
                    VexFlowMeasure.reserveSkyLine(lowerLine, start, end, upBelow);
                    this.crossStaffBeamRooms.set(vfBeam, new CrossStaffBeamRoom(upperLine, lowerLine, start, end,
                        Math.max(...downAbove, upperLine.StaffHeight), Math.min(...upBelow, 0)));
                }
            } else {
                const stemLength: number = (VF as any).STEM_HEIGHT / unitInPixels;
                if (placed[0].up) { // the beam above the notes of the upper staff
                    VexFlowMeasure.reserveSkyLine(upperLine, start, end,
                        placed.filter(note => note.staffLine === upperLine).map(note => note.headY - stemLength));
                } else { // below the notes of the lower staff
                    VexFlowMeasure.reserveBottomLine(lowerLine, start, end,
                        placed.filter(note => note.staffLine === lowerLine).map(note => note.headY + stemLength));
                }
            }
        }
    }

    /** Raises a staffline's sky line from start to end (relative to the staffline) to the highest of the values (the lowest y),
     *  if that is above the staff. */
    private static reserveSkyLine(staffLine: StaffLine, start: number, end: number, values: number[]): void {
        if (values.length > 0 && Math.min(...values) < 0) {
            staffLine.SkyBottomLineCalculator.updateSkyLineInRange(start, end, Math.min(...values));
        }
    }

    /** Lowers a staffline's bottom line from start to end (relative to the staffline) to the lowest of the values (the highest y),
     *  if that is below the staff. */
    private static reserveBottomLine(staffLine: StaffLine, start: number, end: number, values: number[]): void {
        if (values.length > 0 && Math.max(...values) > staffLine.StaffHeight) {
            staffLine.SkyBottomLineCalculator.updateBottomLineInRange(start, end, Math.max(...values));
        }
    }

    /**
     * Draws the beams across staves whose last staff is this measure's (see isCrossStaffBeam()), with the stems of their
     * notes. Called after all staves of the system are drawn: the beam's slope and the stems' lengths come from the notes'
     * y, which follows their stave's final position only once the notes are drawn (Voice.draw() sets their stave).
     */
    public drawCrossStaffBeams(ctx: Vex.IRenderContext): void {
        for (const [, beam] of this.crossStaffBeams) {
            (beam as any).postFormatted = false;
            beam.postFormat();
            this.drawIntoMeasureGroup(ctx, () => beam.setContext(ctx).draw());
        }
    }

    /** Draws what draw() leaves for after all staves of the system (see drawCrossStaffBeams()) into this measure's SVG group, like
     *  the rest of the measure's content: in a group of its own, appended to the measure's group. */
    private drawIntoMeasureGroup(ctx: Vex.IRenderContext, draw: () => void): void {
        const group: SVGGElement = ctx.openGroup() as SVGGElement; // undefined with the canvas backend
        draw();
        ctx.closeGroup();
        if (group && this.svgGElement) {
            this.svgGElement.appendChild(group);
        }
    }

    /** Draws the tuplets of notes on a beam across staves (see drawNotes()), after drawCrossStaffBeams() of all measures of the
     *  system has extended their stems. */
    public drawCrossStaffTuplets(ctx: Vex.IRenderContext): void {
        for (const tuplet of this.crossStaffTuplets) {
            this.drawIntoMeasureGroup(ctx, () => tuplet.setContext(ctx).draw());
        }
    }

    /** Automatically creates beams for notes except beamedNotes, using Vexflow's Beam.generateBeams().
     *  Takes options from this.rules.AutoBeamOptions.
     * @param beamedNotes notes that will not be autobeamed (usually because they are already beamed)
     */
    private autoBeamNotes(beamedNotes: StemmableNote[]): void {
        if (!this.rules.AutoBeamTabs && this.isTabMeasure) { // could also use an option tabBeams to disable beams there completely
            return;
        }
        let autoBeamId: number = 60; // start with 60 to not collide (ids) with xml beams
        /** Link between OSMD note (Note) and Vexflow note (StaveNote).
         * For adding OSMD beams (note.NoteBeam), we also need the note (+ corresponding vfnote)
         * This avoids needing to check (stavenote as any).beam, and registers the beam in the OSMD Note(.NoteBeam).
         */
        interface LinkedNote {
            vfStaveNote: StaveNote;
            sourceNote: Note;
        }
        /** The notes of one beam to generate, the length of the beam group they're in, and their stem direction
         *  (VF.Stem.UP or DOWN) if the measure has several voices (undefined otherwise or if their voice has none). */
        interface AutoBeamCandidate {
            notes: LinkedNote[];
            groupLength: Fraction;
            stemDirection: number;
        }
        this.autoTupletVfBeams = [];
        const separateAutoBeams: AutoBeamCandidate[] = []; // a set of separate beams, each having a set of notes.
        this.autoVfBeams = []; // final VF.Beams will be pushed/collected into this
        let timeSignature: Fraction = this.parentSourceMeasure.ActiveTimeSignature;
        if (!timeSignature) { // this doesn't happen in OSMD, but maybe in a SourceGenerator
            timeSignature = this.parentSourceMeasure.Duration; // suboptimal, can be 1/1 in a 4/4 time signature
        }
        /*if (this.parentSourceMeasure.FirstInstructionsStaffEntries[0]) {
            for (const instruction of this.parentSourceMeasure.FirstInstructionsStaffEntries[0].Instructions) {
                if (instruction instanceof RhythmInstruction) { // there is not always a RhythmInstruction, but this could be useful some time.
                    timeSignature = (instruction as RhythmInstruction).Rhythm;
                }
            }
        }*/
        const autoBeamOptions: AutoBeamOptions = this.rules.AutoBeamOptions;
        let groups: Fraction[] = (autoBeamOptions.groups ?? []).map(group => new Fraction(group[0], group[1], 0, false))
            .filter(group => group.RealValue > 0);
        const userGaveGroups: boolean = groups.length > 0;
        if (!userGaveGroups) {
            groups = VexFlowMeasure.getDefaultAutoBeamGroups(timeSignature);
        }
        // the beam groups of the measure, counted from its start. A pickup measure is counted from its end.
        let pickupOffset: number = 0;
        if (this.parentSourceMeasure.ImplicitMeasure && this.parentSourceMeasure.measureListIndex === 0) {
            pickupOffset = Math.max(0, timeSignature.RealValue - this.parentSourceMeasure.Duration.RealValue);
        }
        const groupStarts: { start: number, length: Fraction }[] = [];
        for (let start: number = 0, i: number = 0; start < pickupOffset + this.parentSourceMeasure.Duration.RealValue; i++) {
            const length: Fraction = groups[i % groups.length];
            groupStarts.push({ start: start, length: length });
            start += length.RealValue;
        }
        /** The beam group that contains the note, as an index in groupStarts. */
        const getGroupIndex: (staffEntry: GraphicalStaffEntry) => number = (staffEntry: GraphicalStaffEntry): number => {
            const timestamp: number = staffEntry.relInMeasureTimestamp.RealValue + pickupOffset + Fraction.FloatInaccuracyTolerance;
            const nextGroupIndex: number = groupStarts.findIndex(group => group.start > timestamp);
            return nextGroupIndex === -1 ? groupStarts.length - 1 : Math.max(0, nextGroupIndex - 1);
        };

        /** Creates a beam for the notes of one tuplet. */
        const beamTupletNotes: (tupletNotes: LinkedNote[]) => void = (tupletNotes: LinkedNote[]): void => {
            const vfBeam: VF.Beam = new VF.Beam(tupletNotes.map(tupletNote => tupletNote.vfStaveNote), true);
            this.scaleBeam(vfBeam);
            this.applyFlatBeams(vfBeam);
            this.applyLedgerLineEngravingRule(vfBeam);
            this.autoTupletVfBeams.push(vfBeam);

            const osmdBeam: Beam = new Beam(autoBeamId++);
            osmdBeam.AutoGenerated = true;
            for (const tupletNote of tupletNotes) {
                osmdBeam.addNoteToBeam(tupletNote.sourceNote);
            }
        };

        // each voice is beamed on its own, so that the notes of another voice don't end or join its beams.
        const voiceEntriesPerVoice: Map<number, [GraphicalStaffEntry, GraphicalVoiceEntry][]> = new Map();
        for (const staffEntry of this.staffEntries) {
            for (const gve of staffEntry.graphicalVoiceEntries) {
                const voiceId: number = gve.parentVoiceEntry.ParentVoice.VoiceId;
                if (!voiceEntriesPerVoice.has(voiceId)) {
                    voiceEntriesPerVoice.set(voiceId, []);
                }
                voiceEntriesPerVoice.get(voiceId).push([staffEntry, gve]);
            }
        }
        for (const voiceEntries of voiceEntriesPerVoice.values()) {
            // with several voices, the stem direction shows the voice. OSMD sets it only for the notes that sound together with
            //   another voice's, the others would get stems by pitch, and VexFlow would break the beam where the direction changes.
            //   So a beam gets the direction of its notes that have one (e.g. from the XML), otherwise the voice's. Rests don't count:
            //   OSMD sets stems up for a main voice's rests that sound together with another voice even if its notes have stems down.
            const getWantedStemDirection: (notes: Note[]) => number = (notes: Note[]): number => {
                const wantedDirection: StemDirectionType = notes.filter(note => !note.isRest())
                    .map(note => note.ParentVoiceEntry.WantedStemDirection)
                    .find(direction => direction === StemDirectionType.Up || direction === StemDirectionType.Down);
                return wantedDirection === undefined ? undefined : wantedDirection === StemDirectionType.Up ? VF.Stem.UP : VF.Stem.DOWN;
            };
            const voiceStemDirection: number = voiceEntriesPerVoice.size > 1 ?
                getWantedStemDirection(voiceEntries.map(([, gve]) => gve.notes[0].sourceNote)) : undefined;
            let consecutiveBeamableNotes: LinkedNote[] = [];
            let consecutiveNotesGroupIndex: number = 0;
            const addAutoBeam: () => void = (): void => {
                const stemDirection: number = voiceStemDirection === undefined ? undefined :
                    getWantedStemDirection(consecutiveBeamableNotes.map(linkedNote => linkedNote.sourceNote)) ?? voiceStemDirection;
                separateAutoBeams.push({ notes: consecutiveBeamableNotes, groupLength: groupStarts[consecutiveNotesGroupIndex].length,
                    stemDirection: stemDirection });
            };
            let currentTuplet: Tuplet;
            let tupletNotesToAutoBeam: LinkedNote[] = [];
            for (const [staffEntry, gve] of voiceEntries) {
                const vfStaveNote: StaveNote = <StaveNote> (gve as VexFlowVoiceEntry).vfStaveNote;
                const gNote: GraphicalNote = gve.notes[0]; // TODO check for all notes within the graphical voice entry
                const linkedNote: LinkedNote = {
                    vfStaveNote: vfStaveNote,
                    sourceNote: gNote.sourceNote
                };
                const groupIndex: number = getGroupIndex(staffEntry);
                const startsNewGroup: boolean = groupIndex !== consecutiveNotesGroupIndex;
                //const noteIsQuarterOrLonger: boolean = gNote.sourceNote.Length.CompareTo(new Fraction(1, 4)) >= 0; // trusting Fraction class, no float check
                const noteIsQuarterOrLonger: boolean = gNote.sourceNote.Length.RealValue - new Fraction(1, 4).RealValue > (-Fraction.FloatInaccuracyTolerance);
                const unbeamableNote: boolean =
                    gve.parentVoiceEntry.IsGrace || // don't beam grace notes
                    noteIsQuarterOrLonger || // don't beam quarter or longer notes
                    beamedNotes.includes(vfStaveNote);
                if (unbeamableNote || startsNewGroup) { // end beam
                    if (consecutiveBeamableNotes.length >= 2) {
                        // if we already have at least 2 notes to beam, beam them. don't beam notes surrounded by quarter notes etc.
                        addAutoBeam();
                    }
                    consecutiveBeamableNotes = []; // reset notes to beam
                    consecutiveNotesGroupIndex = groupIndex;

                    if (unbeamableNote) {
                        continue;
                    }
                    // else, note will be pushed to consecutiveBeamableNotes after tuplet check, also for note on new beat
                }

                // create beams for tuplets separately
                const noteTuplet: Tuplet = gve.notes[0].sourceNote.NoteTuplet;
                if (noteTuplet) {
                    // check if there are quarter notes or longer in the tuplet, then don't beam.
                    // (TODO: check for consecutiveBeamableNotes inside tuplets like for non-tuplet notes above
                    //   e.g quarter eighth eighth -> beam the two eighth notes)
                    let tupletContainsUnbeamableNote: boolean = false;
                    for (const notes of noteTuplet.Notes) {
                        for (const note of notes) {
                            if (note.NoteTypeXml >= NoteType.QUARTER || // quarter note or longer: don't beam
                            // TODO: don't take Note (head) type from XML, but from current model,
                            //   so that rendering can react dynamically to changes compared to the XML.
                            //   however, taking the note length as fraction is tricky because of tuplets.
                            //   a quarter in a triplet has length < quarter, but quarter note head, which Vexflow can't beam.
                                note.ParentVoiceEntry.IsGrace ||
                                note.isRest() && !this.rules.AutoBeamOptions.beam_rests) {
                                tupletContainsUnbeamableNote = true;
                                break;
                            }
                        }
                        if (tupletContainsUnbeamableNote) {
                            break;
                        }
                    }

                    if (!currentTuplet) {
                        currentTuplet = noteTuplet;
                    } else if (currentTuplet !== noteTuplet) { // new tuplet, finish old one
                        if (tupletNotesToAutoBeam.length > 1) {
                            beamTupletNotes(tupletNotesToAutoBeam);
                        }
                        tupletNotesToAutoBeam = [];
                        currentTuplet = noteTuplet;
                    }
                    if (!tupletContainsUnbeamableNote) {
                        tupletNotesToAutoBeam.push(linkedNote);
                    }
                    continue;
                } else {
                    currentTuplet = undefined;
                }

                consecutiveBeamableNotes.push(linkedNote); // also happens on new beat
            }
            if (tupletNotesToAutoBeam.length >= 2) {
                beamTupletNotes(tupletNotesToAutoBeam);
            }
            if (consecutiveBeamableNotes.length >= 2) {
                addAutoBeam();
            }
        }

        for (const autoBeam of separateAutoBeams) {
            // create options for generateBeams
            const generateBeamOptions: any = {
                beam_middle_only: autoBeamOptions.beam_middle_rests_only,
                beam_rests: autoBeamOptions.beam_rests,
                maintain_stem_directions: autoBeamOptions.maintain_stem_directions && autoBeam.stemDirection === undefined,
                stem_direction: autoBeam.stemDirection,
            };
            // the notes are inside one beam group. In simple meters without groups given, VexFlow's default (2/8) still
            //   divides the beat further, e.g. eighths in pairs in 2/2.
            if (userGaveGroups || autoBeam.groupLength.Numerator > 1) {
                generateBeamOptions.groups = [new VF.Fraction(autoBeam.groupLength.Numerator, autoBeam.groupLength.Denominator)];
            }
            const beamVFNotes: StaveNote[] = autoBeam.notes.map(linkedNote => linkedNote.vfStaveNote);
            const newBeams: VF.Beam[] = VF.Beam.generateBeams(beamVFNotes, generateBeamOptions);
            for (const vfBeam of newBeams) {
                this.scaleBeam(vfBeam);
                this.applyFlatBeams(vfBeam);
                this.applyLedgerLineEngravingRule(vfBeam);
                this.autoVfBeams.push(vfBeam);
            }
        }
    }

    /** The default beam groups for automatic beaming in a time signature, as fractions of a whole note:
     *  compound meters (6/8, 9/8, 12/8, 6/4, 6/16...) per dotted beat, 3/8 and 3/16 per measure, 5/8 as 3+2 and 7/8 as 3+2+2
     *  (like MuseScore; the music may also be grouped 2+3 or 2+2+3, which can be given in AutoBeamOptions.groups),
     *  other meters with eighths or shorter as the beat in twos (2/8, 4/8), and simple meters per beat (2/4, 3/4, 4/4, 2/2...).
     */
    public static getDefaultAutoBeamGroups(timeSignature: Fraction): Fraction[] {
        const beats: number = timeSignature.Numerator;
        const beatType: number = timeSignature.Denominator;
        const group: (numberOfBeats: number) => Fraction = (numberOfBeats: number): Fraction => new Fraction(numberOfBeats, beatType, 0, false);
        if (beats % 3 === 0 && (beats > 3 || beatType >= 8)) {
            return [group(3)];
        }
        if (beatType >= 8) {
            if (beats === 5) {
                return [group(3), group(2)];
            }
            if (beats === 7) {
                return [group(3), group(2), group(2)];
            }
            return [group(Math.min(2, beats))];
        }
        return [group(1)];
    }

    /**
     * Enhances engraving for specific scenarios, such as scale runs that reach deep into ledger lines.
     * VexFlow naturally pushes beams far outward to ensure minimum stem lengths. However, for notes
     * extremely high or low on the staff, this results in visually sparse, floating beams. Musicians
     * generally prefer beams to anchor closer to the staff (e.g. the 2nd/3rd line) to reduce visual spread,
     * provided it doesn't violate minimum stem lengths.
     *
     * This patch hooks into VexFlow's calculateSlope method to apply a post-calculation y_shift.
     * By exclusively extending stems (pulling down-stems down and up-stems up), we mathematically
     * guarantee we never squash stems or cross noteheads, perfectly preserving VexFlow's minimum bounds.
     */
    private applyLedgerLineEngravingRule(vfBeam: VF.Beam): void {
        const rules: EngravingRules = this.rules;
        const staffScale: number = this.getStaffScale(this.rules);
        const patchSlope: any = (originalMethod: any): any => {
            return function(this: any): void {
                if (originalMethod) {
                    originalMethod.call(this);
                }

                if (!rules || !rules.OptimizeExtremeLedgerBeams) {
                    return; // Opt-out gate for native VexFlow baseline
                }

                if (!this.notes || this.notes.length === 0) {
                    return;
                }

                const stemDirection: number = this.stem_direction;
                if (stemDirection !== -1 && stemDirection !== 1) {
                    return; // Ignore cross-staff or mixed beams
                }

                const stave: VF.Stave = this.notes[0].getStave();
                if (!stave) {
                    return;
                }

                const isDown: boolean = stemDirection === -1;

                // Require notes reaching deep extreme ledger line depth (>= 3 full ledger lines outside staff, e.g. E6/G6):
                // Down-stems (notes above staff): Y <= Line -3.0 (E6 / 3+ ledger lines above staff)
                // Up-stems (notes below staff): Y >= Line 7.0 (A2 / 3+ ledger lines below staff)
                const thresholdY: number = stave.getYForLine(isDown ? -3.0 : 7.0);
                const hasExtremeLedgerLine: boolean = this.notes.some((note: any) =>
                    note.getYs().some((y: number) => isDown ? y <= thresholdY : y >= thresholdY)
                );

                if (!hasExtremeLedgerLine) {
                    return; // Normal run, let VexFlow render 100% natively.
                }

                const firstStemX: number = this.notes[0].getStemX();
                const lastStemX: number = this.notes[this.notes.length - 1].getStemX();
                let dx: number = lastStemX - firstStemX;
                if (dx === 0) { dx = 1; }

                const MIN_STEM_HEIGHT: number = 28 * staffScale; // ~2.8 staff spaces minimum stem length
                const staffCenterY: number = stave.getYForLine(2); // Y=20 (3rd/middle line of staff)
                const SLANT_AMOUNT: number = 6.0 * staffScale; // 0.6 staff space slant toward extreme note
                const getNoteY: (ys: number[]) => number = (ys: number[]) => isDown ? Math.max(...ys) : Math.min(...ys);

                const firstNoteY: number = getNoteY(this.notes[0].getYs());
                const lastNoteY: number = getNoteY(this.notes[this.notes.length - 1].getYs());

                const isFirstInner: boolean = isDown ? firstNoteY > lastNoteY : firstNoteY < lastNoteY;
                const slantOffset: number = (isDown ? -1 : 1) * SLANT_AMOUNT;
                const proposedFirstY: number = staffCenterY + (isFirstInner ? 0 : slantOffset);
                const proposedLastY: number = staffCenterY + (isFirstInner ? slantOffset : 0);

                this.slope = (proposedLastY - proposedFirstY) / dx;

                // Enforce MIN_STEM_HEIGHT guard across all notes in beam
                let requiredFirstY: number = proposedFirstY;
                for (const note of this.notes) {
                    const ys: number[] = note.getYs();
                    if (ys.length === 0) { continue; }
                    const noteY: number = getNoteY(ys);
                    const stemX: number = note.getStemX();
                    const proposedBeamY: number = proposedFirstY + (stemX - firstStemX) * this.slope;
                    const boundBeamY: number = noteY + (isDown ? MIN_STEM_HEIGHT : -MIN_STEM_HEIGHT);

                    if (isDown ? proposedBeamY < boundBeamY : proposedBeamY > boundBeamY) {
                        const neededFirstY: number = boundBeamY - (stemX - firstStemX) * this.slope;
                        requiredFirstY = isDown ? Math.max(requiredFirstY, neededFirstY) : Math.min(requiredFirstY, neededFirstY);
                    }
                }

                const defaultFirstY: number = this.notes[0].getStemExtents ? this.notes[0].getStemExtents().topY : 0;
                this.y_shift = requiredFirstY - defaultFirstY;
            };
        };

        if ((<any>vfBeam).calculateSlope) {
            (<any>vfBeam).calculateSlope = patchSlope((<any>vfBeam).calculateSlope);
        }
        if ((<any>vfBeam).calculateFlatSlope) {
            (<any>vfBeam).calculateFlatSlope = patchSlope((<any>vfBeam).calculateFlatSlope);
        }
    }

    /**
     * Complete the creation of VexFlow Tuplets in this measure
     */
    public finalizeTuplets(): void {
        // The following line resets the created VF Tuplets and
        // created them brand new. Is this needed? And more importantly,
        // should the old tuplets be removed manually from the notes?
        this.vftuplets = {};
        for (const voiceID in this.tuplets) {
            if (this.tuplets.hasOwnProperty(voiceID)) {
                let vftuplets: VF.Tuplet[] = this.vftuplets[voiceID];
                if (!vftuplets) {
                    vftuplets = this.vftuplets[voiceID] = [];
                }
                for (const tupletBuilder of this.tuplets[voiceID]) {
                    const tupletStaveNotes: VF.StaveNote[] = [];
                    const tupletVoiceEntries: VexFlowVoiceEntry[] = tupletBuilder[1];
                    for (const tupletVoiceEntry of tupletVoiceEntries) {
                      tupletStaveNotes.push(((tupletVoiceEntry).vfStaveNote as StaveNote));
                    }
                    if (tupletStaveNotes.length > 1) {
                      const tuplet: Tuplet = tupletBuilder[0];
                      const notesOccupied: number = tuplet.Notes[0][0].NormalNotes;
                      const bracketed: boolean = tuplet.shouldBeBracketed(
                        this.rules.TupletsBracketedUseXMLValue,
                        this.rules.TupletsBracketed,
                        this.rules.TripletsBracketed,
                        this.isTabMeasure,
                        this.rules.TabTupletsBracketed
                      );
                      let location: number = VF.Tuplet.LOCATION_TOP;
                      if (tuplet.tupletLabelNumberPlacement === PlacementEnum.Below) {
                          location = VF.Tuplet.LOCATION_BOTTOM;
                      }
                      let yOffset: number = 0;
                      if (this.isTabMeasure) {
                        yOffset = this.rules.TabTupletYOffsetBottom * 10;
                        if (location === VF.Tuplet.LOCATION_TOP) {
                            yOffset = this.rules.TabTupletYOffsetTop * -10;
                            const firstNote: Note = tuplet.Notes[0][0];
                            if (firstNote?.hasTabEffects()) {
                                yOffset -= this.rules.TabTupletYOffsetEffects * 10;
                            }
                        }
                      }
                      const vftuplet: VF.Tuplet = new VF.Tuplet(tupletStaveNotes,
                        {
                          bracketed: bracketed,
                          location: location,
                          notes_occupied: notesOccupied,
                          num_notes: tuplet.TupletLabelNumber, //, location: -1, ratioed: true
                          ratioed: tuplet.Ratioed,
                          y_offset: yOffset,
                        });
                      const staffScale: number = this.getStaffScale(this.rules);
                      if (staffScale !== 1) {
                          (vftuplet as any).point *= staffScale;
                          (vftuplet as any).resolveGlyphs();
                      }
                      vftuplets.push(vftuplet);
                    } else {
                        // Fewer than two notes to draw in this measure, e.g. a cross-staff tuplet with one note in this staff, or a tuplet
                        //   with invisible rests (MusicSheetCalculator adds a hidden note to its tuplet only if it shares its notehead with
                        //   a visible unison note). No VexFlow tuplet for it, but keep its place in the list, so that
                        //   this.vftuplets[voiceID][i] stays the VexFlow tuplet of this.tuplets[voiceID][i], as draw() pairs them.
                        vftuplets.push(undefined);
                    }
                }
            }
        }
    }

    public layoutStaffEntry(graphicalStaffEntry: GraphicalStaffEntry): void {
        return;
    }

    /** Whether a grace note gets the slash given in the XML (slash="yes"): only the first of several grace notes in a row
     *  (Vexflow would draw a slash through each of them), and not a hidden one (Vexflow would draw its slash anyway). */
    private hasGraceSlash(graceGve: GraphicalVoiceEntry, isFirstGraceNote: boolean): boolean {
        return isFirstGraceNote && graceGve.parentVoiceEntry.GraceNoteSlash &&
            graceGve.notes.some((note: GraphicalNote) => note.sourceNote.isVisible());
    }

    public graphicalMeasureCreatedCalculations(): void {
        let graceSlur: boolean;
        let graceGVoiceEntriesBefore: GraphicalVoiceEntry[] = [];
        const graveGVoiceEntriesAdded: GraphicalVoiceEntry[] = [];
        for (const graphicalStaffEntry of this.staffEntries as VexFlowStaffEntry[]) {
            for (const key of graphicalStaffEntry.vfKeys) {
                key.attachedToNote = false;
            }
        }
        for (const graphicalStaffEntry of this.staffEntries as VexFlowStaffEntry[]) {
            graceSlur = false;
            graceGVoiceEntriesBefore = [];
            const voicesWithGraceAfterMainNote: Set<Voice> = new Set<Voice>();
            // create vex flow Stave Notes:
            for (const gve of graphicalStaffEntry.graphicalVoiceEntries) {
                if (gve.parentVoiceEntry.IsGrace) {
                    graveGVoiceEntriesAdded.push(gve);
                    if (gve.parentVoiceEntry.GraceAfterMainNote) {
                        // grace notes after their main note (a Nachschlag, e.g. ending a trill at the end of the measure) share
                        //   the main note's staff entry (see InstrumentReader.attachGraceNotesAfterMainNote), but are drawn as
                        //   stand-alone grace notes right of it: own tickables of the vexflow voice (added below),
                        //   not a GraceNoteGroup attached to a following main note.
                        gve.GraceSlash = this.hasGraceSlash(gve, !voicesWithGraceAfterMainNote.has(gve.parentVoiceEntry.ParentVoice));
                        voicesWithGraceAfterMainNote.add(gve.parentVoiceEntry.ParentVoice);
                        (gve as VexFlowVoiceEntry).vfStaveNote = VexFlowConverter.StaveNote(gve);
                        continue;
                    }
                    // save grace notes for the next non-grace note
                    graceGVoiceEntriesBefore.push(gve);
                    if (!graceSlur) {
                        graceSlur = gve.parentVoiceEntry.GraceSlur;
                    }
                    continue;
                }
                (gve as VexFlowVoiceEntry).vfStaveNote = VexFlowConverter.StaveNote(gve);
                //if (!gve.notes[0].sourceNote.PrintObject) {
                    // note can now also be added as StaveNote instead of GhostNote, because we set it to transparent

                    // previous method: add as GhostNote instead of StaveNote. Can cause formatting issues if critical notes are missing in the measure
                    // don't render note. add ghost note, otherwise Vexflow can have issues with layouting when voices not complete.
                    //(gve as VexFlowVoiceEntry).vfStaveNote = VexFlowConverter.GhostNote(gve.notes[0].sourceNote.Length);
                    //graceGVoiceEntriesBefore = []; // if note is not rendered, its grace notes shouldn't be rendered, might need to be removed
                    //continue;
                //}
                if (graceGVoiceEntriesBefore.length > 0) {
                    // add grace notes that came before this main note to a GraceNoteGroup in Vexflow, attached to the main note
                    const graceNotes: VF.GraceNote[] = [];
                    for (let i: number = 0; i < graceGVoiceEntriesBefore.length; i++) {
                        const gveGrace: VexFlowVoiceEntry = <VexFlowVoiceEntry>graceGVoiceEntriesBefore[i];
                        //if (gveGrace.notes[0].sourceNote.PrintObject) {
                        // grace notes should generally be rendered independently of main note instead of skipped if main note is invisible
                        // could be an option to make grace notes transparent if main note is transparent. set grace notes' PrintObject to false then.
                        gveGrace.GraceSlash = this.hasGraceSlash(gveGrace, i === 0);
                        const vfStaveNote: StaveNote = VexFlowConverter.StaveNote(gveGrace);
                        gveGrace.vfStaveNote = vfStaveNote;
                        this.attachInStaffKeys(graphicalStaffEntry, vfStaveNote);
                        graceNotes.push(vfStaveNote);
                    }
                    const graceNoteGroup: VF.GraceNoteGroup = new VF.GraceNoteGroup(graceNotes, graceSlur);
                    let xMargin: number = this.rules.GraceNoteGroupXMargin;
                    if (graceNotes.length > 1) {
                        xMargin /= 3; // prevent overlap. multiple grace notes end up closer to the main note.
                    }
                    (graceNoteGroup as any).spacing = xMargin * 10 * this.getStaffScale(this.rules);
                    ((gve as VexFlowVoiceEntry).vfStaveNote as StaveNote).addModifier(0, graceNoteGroup);
                    graceGVoiceEntriesBefore = [];
                }
            }
            // remaining grace notes without a main note after them in this staff entry (e.g. at the end of the measure,
            //   or in a voice that has no other note here), turned into stand-alone grace notes:
            const voicesWithStandAloneGrace: Set<Voice> = new Set<Voice>();
            for (const graceGve of graceGVoiceEntriesBefore) {
                graceGve.GraceSlash = this.hasGraceSlash(graceGve, !voicesWithStandAloneGrace.has(graceGve.parentVoiceEntry.ParentVoice));
                voicesWithStandAloneGrace.add(graceGve.parentVoiceEntry.ParentVoice);
                (graceGve as VexFlowVoiceEntry).vfStaveNote = VexFlowConverter.StaveNote(graceGve);
                (graceGve as VexFlowVoiceEntry).isStandAloneGrace = true;
            }
        }

        // const t0: number = performance.now();
        this.finalizeBeams();
        // const t1: number = performance.now();
        // console.log("Call to finalizeBeams in VexFlowMeasure took " + (t1 - t0) + " milliseconds.");

        this.finalizeTuplets();

        const voices: Voice[] = this.getVoicesWithinMeasure();

        // Calculate offsets for fingerings and string numbers.
        if (this.rules.RenderFingerings || this.rules.RenderStringNumbersClassical) {
            for (const graphicalStaffEntry of this.staffEntries as VexFlowStaffEntry[]) {
                graphicalStaffEntry.setModifierXOffsets();
            }
        }

        for (const voice of voices) {
            if (!voice) {
                continue;
            }
            //const isMainVoice: boolean = !(voice instanceof LinkedVoice);

            // add a vexFlow voice for this voice:
            this.vfVoices[voice.VoiceId] = new VF.Voice({
                        beat_value: this.parentSourceMeasure.ActiveTimeSignature.Denominator,
                        num_beats: this.parentSourceMeasure.ActiveTimeSignature.Numerator,
                        resolution: VF.RESOLUTION,
                    }).setMode(VF.Voice.Mode.SOFT);

            const restFilledEntries: GraphicalVoiceEntry[] = this.getRestFilledVexFlowStaveNotesPerVoice(voice);
                    // .sort((a,b) => a.)
            // the staff entry whose in-measure clef this voice has drawn (once, e.g. not before each stand-alone grace note there)
            let staffEntryWithClef: VexFlowStaffEntry;
            // create vex flow voices and add tickables to it:
            for (const voiceEntry of restFilledEntries) {
                if (voiceEntry.parentVoiceEntry) {
                    if (voiceEntry.parentVoiceEntry.IsGrace && !voiceEntry.parentVoiceEntry.GraceAfterMainNote &&
                        !(voiceEntry as VexFlowVoiceEntry).isStandAloneGrace) {
                        continue;
                    }
                }

                const vexFlowVoiceEntry: VexFlowVoiceEntry = voiceEntry as VexFlowVoiceEntry;
                if (vexFlowVoiceEntry.vfStaveNote.getTicks().denominator === 0) {
                    vexFlowVoiceEntry.vfStaveNote.getTicks().denominator = 1;
                    // TODO not sure why the ticks aren't calculated correctly, see #1073
                    // if denominator === 0, addTickable() below goes into an infinite loop.
                    // continue; // previous solution, but can lead to valid notes skipped, further problems, see #1073
                }

                // Fix tick values for tuplet notes to ensure cross-voice alignment.
                // VexFlow calculates ticks based on note type and time-modification, but when
                // different voices use different normal-type values in their tuplets, the calculated
                // ticks can differ even for notes at the same timestamp. We use graphicalNoteLength
                // (which represents the actual musical duration) to calculate correct tick values.
                // The same correction is applied when the XML <type> (+<dot>s) disagrees with the
                // actual <duration> (e.g. an invisible rest with type half + dot, but a duration of
                // only 2.5 quarters): otherwise the vexflow tick counting of the voice goes out of
                // sync and all following notes of the voice are misaligned with the other voices.
                if (voiceEntry.notes.length > 0 && voiceEntry.notes[0].sourceNote) {
                    const sourceNote: Note = voiceEntry.notes[0].sourceNote;
                    const graphicalLength: Fraction = voiceEntry.notes[0].graphicalNoteLength;
                    const vfTicks: VF.Fraction = vexFlowVoiceEntry.vfStaveNote.getTicks();
                    // whole measure rests keep their vexflow "w" ticks: nothing follows them
                    //   in the voice, and correcting them would change spacing unnecessarily.
                    const isWholeMeasureRest: boolean = sourceNote.IsWholeMeasureRest ||
                        graphicalLength.RealValue === this.parentSourceMeasure.ActiveTimeSignature.RealValue;
                    const ticksMismatch: boolean =
                        Math.abs(vfTicks.value() - graphicalLength.RealValue * VF.RESOLUTION) > 0.001;
                    // (not for stand-alone grace notes, whose vexflow ticks the rest filling above has used and fitted)
                    if (!vexFlowVoiceEntry.isStandAloneGrace && (sourceNote.NoteTuplet ||
                        (ticksMismatch && !isWholeMeasureRest && !voiceEntry.parentVoiceEntry?.IsGrace))) {
                        // Calculate ticks using VexFlow Fraction to preserve precision.
                        // graphicalLength.RealValue is the note length as a fraction of a whole note.
                        // VF.RESOLUTION (e.g., 16384) is the number of ticks for a whole note.
                        // We use Fraction arithmetic to avoid floating-point precision issues.
                        // Fraction keeps the whole part apart (WholeValue), so a length of a whole note or more needs the expanded numerator.
                        vfTicks.numerator = graphicalLength.GetExpandedNumerator() * VF.RESOLUTION;
                        vfTicks.denominator = graphicalLength.Denominator;
                        // Simplify the fraction to reduce large numbers
                        vfTicks.simplify();
                    }
                }

                // check for in-measure clefs:
                // Note: we used to only add clefs in main voice to not add them twice,
                //   but there are many legitimate clefs e.g. in 2nd voices, and this doesn't seem to cause issues.
                //if (isMainVoice) {
                const vfse: VexFlowStaffEntry = vexFlowVoiceEntry.parentStaffEntry as VexFlowStaffEntry;
                // (not for grace notes after their main note, which share its staff entry but are drawn right of it)
                if (vfse && !voiceEntry.parentVoiceEntry?.GraceAfterMainNote) {
                    this.attachInStaffKeys(vfse, vexFlowVoiceEntry.vfStaveNote as VF.StaveNote);
                }
                if (vfse && vfse.vfClefBefore && vfse.vfKeys.length === 0 &&
                    !voiceEntry.parentVoiceEntry?.GraceAfterMainNote && vfse !== staffEntryWithClef) {
                    staffEntryWithClef = vfse;
                    // the clef is drawn with the style of a hidden note's notehead: transparent, or with RenderHiddenNotes in
                    //   HiddenNotesColor (VexFlowVoiceEntry.color()); the notes of a hidden voice are transparent too
                    const clefNote: Note = voiceEntry.notes[0]?.sourceNote;
                    if (clefNote && (!clefNote.PrintObject || !clefNote.isVisible())) {
                        const clefColor: string = this.rules.DefaultColorMusic || "#000000";
                        // need to cast to any because ClefNote actually extends Note, which extends Tickable, which extends Element,
                        //   which has setStyle. But in our definitions, Tickable doesn't implement anything, so it doesn't have setStyle.
                        (vfse.vfClefBefore as any).setStyle({ fillStyle: clefColor, strokeStyle: clefColor });
                    }
                    // add clef as NoteSubGroup so that we get modifier layouting
                    const clefModifier: NoteSubGroup = this.createInStaffSubGroup([vfse.vfClefBefore]);
                    const vfStaveNote: any = vexFlowVoiceEntry.vfStaveNote;
                    if (vfStaveNote && typeof vfStaveNote.addModifier === "function") {
                        vfStaveNote.addModifier(0, clefModifier);
                    }
                }

                if (voiceEntry.notes.length === 0 || !voiceEntry.notes[0] || !voiceEntry.notes[0].sourceNote.isVisible()) {
                    // GhostNote: still allow in-measure clefs on invisible notes, but skip other modifiers.
                    this.vfVoices[voice.VoiceId].addTickable(vexFlowVoiceEntry.vfStaveNote);
                    continue;
                }

                if (!voiceEntry.parentVoiceEntry?.IsGrace) {
                    // add fingering
                    if (voiceEntry.parentVoiceEntry && this.rules.RenderFingerings) {
                        if (this.rules.FingeringPosition === PlacementEnum.Left ||
                            this.rules.FingeringPosition === PlacementEnum.Right) {
                                this.createFingerings(voiceEntry);
                        } // else created in MusicSheetCalculator.calculateFingerings() as Labels
                    }
                    if (voiceEntry.parentVoiceEntry && this.rules.RenderStringNumbersClassical) {
                        this.createStringNumber(voiceEntry);
                    }

                    // add Arpeggio
                    this.createArpeggio(voiceEntry);
                }

                this.vfVoices[voice.VoiceId].addTickable(vexFlowVoiceEntry.vfStaveNote);
            }
        }
        this.createInStaffInstructionVoice();
        this.setStemDirectionFromVexFlow();
        for (const graceGVoiceEntry of graveGVoiceEntriesAdded) {
            if (this.rules.RenderFingerings) {
                this.createFingerings(graceGVoiceEntry);
            }
            if (this.rules.RenderStringNumbersClassical) {
                this.createStringNumber(graceGVoiceEntry);
            }
            this.createArpeggio(graceGVoiceEntry);
        }
        this.createArticulations();
        this.createOrnaments();
        this.scaleNoteModifiers();
    }

    /** Scales a beam's thickness and partial beam length by the scale, by default getStaffScale(). */
    private scaleBeam(vfBeam: VF.Beam, scale: number = this.getStaffScale(this.rules)): void {
        if (scale !== 1) {
            (vfBeam as any).render_options.beam_width *= scale;
            (vfBeam as any).render_options.partial_beam_length *= scale;
            (vfBeam as any).render_options.stemlet_extension *= scale;
        }
    }

    /** Makes a beam flat with EngravingRules.FlatBeams, its offsets scaled by getStaffScale(). */
    private applyFlatBeams(vfBeam: VF.Beam): void {
        if (!this.rules.FlatBeams) {
            return;
        }
        const scale: number = this.getStaffScale(this.rules);
        const renderOptions: any = (vfBeam as any).render_options;
        renderOptions.flat_beams = true;
        renderOptions.flat_beam_offset = this.rules.FlatBeamOffset * scale;
        renderOptions.flat_beam_offset_per_beam = this.rules.FlatBeamOffsetPerBeam * scale;
        // used when VexFlow calculates the offset itself (offsets <= 0)
        renderOptions.min_flat_beam_offset *= scale;
    }

    /** Scales the modifiers of this measure's notes by getStaffScale(). */
    private scaleNoteModifiers(): void {
        const scale: number = this.getStaffScale(this.rules);
        if (scale === 1) {
            return;
        }
        for (const gse of this.staffEntries) {
            for (const gve of gse.graphicalVoiceEntries as VexFlowVoiceEntry[]) {
                VexFlowConverter.scaleNoteModifiers(gve.vfStaveNote as VF.StemmableNote, scale);
            }
        }
    }

    /** Creates a group of clef and key changes before a note, its padding scaled with the staff. */
    private createInStaffSubGroup(instructions: VF.Note[]): NoteSubGroup {
        return VexFlowStaffScale.createNoteSubGroup(instructions, this.getStaffScale(this.rules));
    }

    /** Share modifier spacing with the note's accidentals, and keep clef/key order explicit. */
    private attachInStaffKeys(entry: VexFlowStaffEntry, note: VF.StaveNote): void {
        const keys: VexFlowKeySignatureNote[] = entry.vfKeys.filter(key => !key.attachedToNote);
        if (keys.length === 0) {
            return;
        }
        const instructions: VF.Note[] = entry.vfClefBefore ? [entry.vfClefBefore, ...keys] : keys;
        for (const instruction of instructions) {
            instruction.setStave(this.stave);
        }
        if (entry.vfClefBefore) {
            // Instructions remain visible when their anchor note is hidden.
            const color: string = this.rules.DefaultColorMusic || "#000000";
            (entry.vfClefBefore as any).setStyle({fillStyle: color, strokeStyle: color});
        }
        note.addModifier(0, this.createInStaffSubGroup(instructions));
        for (const key of keys) {
            key.attachedToNote = true;
        }
    }

    protected createInStaffInstructionVoice(): void {
        const entries: VexFlowStaffEntry[] = (this.staffEntries as VexFlowStaffEntry[])
            .filter((entry: VexFlowStaffEntry): boolean => entry.vfKeys.some((key: VexFlowKeySignatureNote): boolean => !key.attachedToNote));
        if (entries.length === 0) {
            return;
        }
        // A graphical-only voice positions signatures where no note starts.
        const voice: VF.Voice = new VF.Voice({num_beats: 4, beat_value: 4}).setMode(VF.Voice.Mode.SOFT);
        const start: Fraction = entries[0].sourceStaffEntry.Timestamp;
        if (start.RealValue > 0) {
            voice.addTickables(VexFlowConverter.GhostNotes(start));
        }
        for (let index: number = 0; index < entries.length; index++) {
            const entry: VexFlowStaffEntry = entries[index];
            const end: Fraction = entries[index + 1]?.sourceStaffEntry.Timestamp || this.parentSourceMeasure.Duration;
            const duration: Fraction = Fraction.minus(end, entry.sourceStaffEntry.Timestamp);
            const keys: VF.KeySigNote[] = entry.vfKeys.filter((key: VexFlowKeySignatureNote): boolean => !key.attachedToNote);
            const instructions: VF.Note[] = entry.vfClefBefore ? [entry.vfClefBefore, ...keys] : keys;
            const carrier: VF.GhostNote = VexFlowKeySignatureNote.createCarrier(instructions, this.stave, this.getStaffScale(this.rules));
            entry.vfInStaffInstructionNote = carrier;
            const vfTicks: VF.Fraction = carrier.getTicks();
            vfTicks.numerator = duration.GetExpandedNumerator() * VF.RESOLUTION;
            vfTicks.denominator = duration.Denominator;
            vfTicks.simplify();
            voice.addTickable(carrier);
        }
        const voiceId: number = Math.min(0, ...Object.keys(this.vfVoices).map(Number)) - 1;
        this.vfVoices[voiceId] = voice;
    }

    private createArpeggio(voiceEntry: GraphicalVoiceEntry): void {
        if (voiceEntry.parentVoiceEntry && voiceEntry.parentVoiceEntry.Arpeggio) {
            const arpeggio: Arpeggio = voiceEntry.parentVoiceEntry.Arpeggio;
            // TODO right now our arpeggio object has all arpeggio notes from arpeggios across all voices.
            // see VoiceGenerator. Doesn't matter for Vexflow for now though
            if (voiceEntry.notes && voiceEntry.notes.length > 1) {
                const type: VF.Stroke.Type = VexFlowConverter.StrokeTypeFromArpeggioType(arpeggio.type);
                const stroke: VF.Stroke = new VF.Stroke(type, {
                    all_voices: this.rules.ArpeggiosGoAcrossVoices
                    // default: false. This causes arpeggios to always go across all voices, which is often unwanted.
                    // also, this can cause infinite height of stroke, see #546
                });
                //if (arpeggio.notes.length === vexFlowVoiceEntry.notes.length) { // different workaround for endless y bug
                if (this.rules.RenderArpeggios) {
                    (voiceEntry as VexFlowVoiceEntry).vfStaveNote.addStroke(0, stroke);
                }
            } else {
                log.debug(`[OSMD] arpeggio in measure ${this.MeasureNumber} could not be drawn.
                voice entry had less than two notes, arpeggio is likely between voice entries, not currently supported in Vexflow.`);
                // TODO: create new arpeggio with all the arpeggio's notes (arpeggio.notes), perhaps with GhostNotes in a new vfStaveNote. not easy.
            }
        }
    }

    /**
     * Copy the stem directions chosen by VexFlow to the StemDirection variable of the graphical notes
     */
    private setStemDirectionFromVexFlow(): void {
        //if StemDirection was not set then read out what VexFlow has chosen
        for ( const vfStaffEntry of this.staffEntries ) {
            for ( const gVoiceEntry of vfStaffEntry.graphicalVoiceEntries) {
                for ( const gnote of gVoiceEntry.notes) {
                    const vfnote: [StemmableNote , number] = (gnote as VexFlowGraphicalNote).vfnote;
                    if (!vfnote || !vfnote[0]) {
                        continue;
                    }

                    const vfStemDir: number = vfnote[0].getStemDirection();
                    switch (vfStemDir) {
                        case (VF.Stem.UP):
                            gVoiceEntry.parentVoiceEntry.StemDirection = StemDirectionType.Up;
                            break;
                        case (VF.Stem.DOWN):
                            gVoiceEntry.parentVoiceEntry.StemDirection = StemDirectionType.Down;
                            break;
                        default:
                    }
                }
            }
        }
    }

    /**
     * Create the articulations for all notes of the current staff entry
     */
    protected createArticulations(): void {
        for (let idx: number = 0, len: number = this.staffEntries.length; idx < len; ++idx) {
            const graphicalStaffEntry: VexFlowStaffEntry = (this.staffEntries[idx] as VexFlowStaffEntry);

            // create vex flow articulation:
            const graphicalVoiceEntries: GraphicalVoiceEntry[] = graphicalStaffEntry.graphicalVoiceEntries;
            for (const gve of graphicalVoiceEntries) {
                const vfStaveNote: StemmableNote = (gve as VexFlowVoiceEntry).vfStaveNote;
                VexFlowConverter.generateArticulations(vfStaveNote, gve.notes[0], this.rules);
            }
        }
    }

    /**
     * Create the ornaments for all notes of the current staff entry
     */
    protected createOrnaments(): void {
        for (let idx: number = 0, len: number = this.staffEntries.length; idx < len; ++idx) {
            const graphicalStaffEntry: VexFlowStaffEntry = (this.staffEntries[idx] as VexFlowStaffEntry);
            const gvoices: { [voiceID: number]: GraphicalVoiceEntry } = graphicalStaffEntry.graphicalVoiceEntries;

            for (const voiceID in gvoices) {
                if (gvoices.hasOwnProperty(voiceID)) {
                    const vfStaveNote: StemmableNote = (gvoices[voiceID] as VexFlowVoiceEntry).vfStaveNote;
                    const ornamentContainer: OrnamentContainer = gvoices[voiceID].notes[0].sourceNote.ParentVoiceEntry.OrnamentContainer;
                    if (ornamentContainer) {
                        VexFlowConverter.generateOrnaments(vfStaveNote, ornamentContainer);
                    }
                }
            }
        }
    }

    /** Creates vexflow fingering elements.
     * Note that this is currently only used for Left and Right fingering positions, not Above and Below,
     * in which case they are instead added via MusicSheetCalculator.calculateFingerings() as Labels with bounding boxes.
     */
    protected createFingerings(voiceEntry: GraphicalVoiceEntry): void {
        const vexFlowVoiceEntry: VexFlowVoiceEntry = voiceEntry as VexFlowVoiceEntry;
        const staffScale: number = this.getStaffScale(this.rules);
        let numberOfFingerings: number = 0;
        // count total number of fingerings
        for (const note of voiceEntry.notes) {
            const fingering: TechnicalInstruction = note.sourceNote.Fingering;
            if (fingering) {
                numberOfFingerings++;
            }
        }
        const fingeringInstructions: TechnicalInstruction[] = [];
        for (const instruction of voiceEntry.parentVoiceEntry.TechnicalInstructions) {
            if (instruction.type === TechnicalInstructionType.Fingering) {
                fingeringInstructions.push(instruction);
            }
        }
        if (fingeringInstructions.length > numberOfFingerings) { // likely multiple instructions per note given (e.g. Sibelius)
            // assign fingerings to notes
            let unassignedFingeringIndex: number = 0;
            for (const note of voiceEntry.notes) {
                if (!note.sourceNote.Fingering) {
                    if (unassignedFingeringIndex > fingeringInstructions.length - 1) {
                        break;
                    }
                    note.sourceNote.Fingering = fingeringInstructions[unassignedFingeringIndex];
                    unassignedFingeringIndex++;
                } else {
                    unassignedFingeringIndex++; // we already assigned this fingering to a note, skip.
                }
            }
        }
        let fingeringIndex: number = -1;
        for (const note of voiceEntry.notes) {
            const fingering: TechnicalInstruction = note.sourceNote.Fingering;
            if (!fingering) {
                fingeringIndex++;
                continue;
            }
            fingeringIndex++; // 0 for first fingering
            let fingeringPosition: PlacementEnum = this.rules.FingeringPosition;
            //currently only relevant for grace notes, because we create other fingerings above/below in MusicSheetCalculator.createFingerings
            if (this.rules.FingeringPositionGrace === PlacementEnum.AboveOrBelow) {
                //if (this.rules.FingeringPosition === PlacementEnum.AboveOrBelow) {
                if (this.isUpperStaffOfInstrument()) { // (e.g. piano right hand)
                    fingeringPosition = PlacementEnum.Above;
                } else if (this.isLowerStaffOfInstrument()) {
                    fingeringPosition = PlacementEnum.Below;
                }
            }
            if (fingering.placement !== PlacementEnum.NotYetDefined) {
                fingeringPosition = fingering.placement;
            }
            let offsetX: number = this.rules.FingeringOffsetX * staffScale;
            let modifierPosition: number; // VF.Stavemodifier.Position
            switch (fingeringPosition) {
                default:
                case PlacementEnum.Left:
                    modifierPosition = VF.StaveModifier.Position.LEFT;
                    offsetX -= note.baseFingeringXOffset * unitInPixels * staffScale;
                    break;
                case PlacementEnum.Right:
                    modifierPosition = VF.StaveModifier.Position.RIGHT;
                    offsetX += note.baseFingeringXOffset * unitInPixels * staffScale;
                    break;
                case PlacementEnum.Above:
                    modifierPosition = VF.StaveModifier.Position.ABOVE;
                    break;
                case PlacementEnum.Below:
                    modifierPosition = VF.StaveModifier.Position.BELOW;
                    break;
                case PlacementEnum.NotYetDefined: // automatic fingering placement, could be more complex/customizable
                    const sourceStaff: Staff = voiceEntry.parentStaffEntry.sourceStaffEntry.ParentStaff;
                    if (voiceEntry.notes.length > 1 || voiceEntry.parentStaffEntry.graphicalVoiceEntries.length > 1) {
                        modifierPosition = VF.StaveModifier.Position.LEFT;
                    } else if (sourceStaff.idInMusicSheet === 0) {
                        modifierPosition = VF.StaveModifier.Position.ABOVE;
                        fingeringPosition = PlacementEnum.Above;
                    } else {
                        modifierPosition = VF.StaveModifier.Position.BELOW;
                        fingeringPosition = PlacementEnum.Below;
                    }
            }

            const fretFinger: VF.FretHandFinger = new VF.FretHandFinger(fingering.value);
            VexFlowConverter.setVexFlowTextFontFamily((fretFinger as any).font, this.rules);
            fretFinger.setPosition(modifierPosition);
            fretFinger.setOffsetX(offsetX);
            if (fingeringPosition === PlacementEnum.Above || fingeringPosition === PlacementEnum.Below) {
                const offsetYSign: number = fingeringPosition === PlacementEnum.Above ? -1 : 1; // minus y is up
                const ordering: number = fingeringPosition === PlacementEnum.Above ? fingeringIndex :
                    numberOfFingerings - 1 - fingeringIndex; // reverse order for fingerings below staff
                if (this.rules.FingeringInsideStafflines && numberOfFingerings > 1) { // y-shift for single fingering is ok
                    // experimental, bounding boxes wrong for fretFinger above/below, better would be creating Labels
                    // set y-shift. vexflow fretfinger simply places directly above/below note
                    const perFingeringShift: number = fretFinger.getWidth() / 2 * staffScale;
                    const shiftCount: number = numberOfFingerings * 2.5;
                    fretFinger.setOffsetY(offsetYSign * (ordering + shiftCount) * perFingeringShift);
                } else if (!this.rules.FingeringInsideStafflines) { // use StringNumber for placement above/below stafflines
                    const stringNumber: VF.StringNumber = new VF.StringNumber(fingering.value);
                    VexFlowConverter.setVexFlowTextFontFamily((stringNumber as any).font, this.rules);
                    stringNumber.radius = 0; // hack to remove the circle around the number
                    stringNumber.setPosition(modifierPosition);
                    stringNumber.setOffsetY(offsetYSign * ordering * stringNumber.getWidth() * 2 / 3 * staffScale);
                    // Vexflow made a mess with the addModifier signature that changes through each class so we just cast to any :(
                    vexFlowVoiceEntry.vfStaveNote.addModifier((fingeringIndex as any), (stringNumber as any));
                    continue;
                }
            }
            // if (vexFlowVoiceEntry.vfStaveNote.getCategory() === "tabnotes") {
              // TODO this doesn't work yet for tabnotes. don't add fingering for tabs for now.
              // vexFlowVoiceEntry.vfStaveNote.addModifier(fretFinger, fingeringIndex);

            // Vexflow made a mess with the addModifier signature that changes through each class so we just cast to any :(
            vexFlowVoiceEntry.vfStaveNote.addModifier((fingeringIndex as any), (fretFinger as any));
        }
    }

    protected createStringNumber(voiceEntry: GraphicalVoiceEntry): void {
        const vexFlowVoiceEntry: VexFlowVoiceEntry = voiceEntry as VexFlowVoiceEntry;
        const staffScale: number = this.getStaffScale(this.rules);
        voiceEntry.notes.forEach((note, stringIndex) => {
            const stringInstruction: TechnicalInstruction = note.sourceNote.StringInstruction;
            if (stringInstruction) {
                let stringNumber: string = stringInstruction.value;
                switch (stringNumber) {
                    case "1":
                        stringNumber = "I";
                        break;
                    case "2":
                        stringNumber = "II";
                        break;
                    case "3":
                        stringNumber = "III";
                        break;
                    case "4":
                        stringNumber = "IV";
                        break;
                    case "5":
                        stringNumber = "V";
                        break;
                    case "6":
                        stringNumber = "VI";
                        break;
                    default:
                        // log.warn("stringNumber > 6 not supported"); // TODO do we need to support more?
                        // leave stringNumber as is, warning not really necessary
                }
                const vfStringNumber: VF.StringNumber = new VF.StringNumber(stringNumber);
                VexFlowConverter.setVexFlowTextFontFamily((vfStringNumber as any).font, this.rules);
                // Remove circle from string number. Not needed for
                // disambiguation from fingerings since we use Roman
                // Numerals for RenderStringNumbersClassical
                vfStringNumber.radius = 0;
                const offsetY: number = -this.rules.StringNumberOffsetY * staffScale;
                // if (note.sourceNote.halfTone < 50) { // place string number a little higher for notes with ledger lines below staff
                //     // TODO also check for treble clef (adjust for viola, cello, etc)
                //     offsetY += 10;
                // }
                if (voiceEntry.notes.length > 1 || voiceEntry.parentStaffEntry.graphicalVoiceEntries.length > 1) {
                    vfStringNumber.setOffsetX(note.baseStringNumberXOffset * 13 * staffScale);
                    vfStringNumber.setPosition(VF.Modifier.Position.RIGHT);
                } else {
                    vfStringNumber.setPosition(VF.Modifier.Position.ABOVE);
                }
                vfStringNumber.setOffsetY(offsetY);

                vexFlowVoiceEntry.vfStaveNote.addModifier((stringIndex as any), (vfStringNumber as any)); // see addModifier() above
            }
        });
    }

    /**
     * Creates a line from 'top' to this measure, of type 'lineType'
     * @param top
     * @param lineType
     */
    public lineTo(top: VexFlowMeasure, lineType: any, xShift: number = 0): void {
        const connector: VF.StaveConnector = new VF.StaveConnector(top.getVFStave(), this.stave);
        connector.setType(lineType);
        if (xShift !== 0) {
            connector.setXShift(xShift);
        }
        this.connectors.push(connector);
    }

    /** Moves this measure's begin repeat connectors to x, relative to their staves (see VexFlowMusicSystem.alignNoteStarts()). */
    public setRepeatBeginConnectorsX(x: number): void {
        for (const connector of this.connectors) {
            if ((connector as any).type === VF.StaveConnector.type.BOLD_DOUBLE_LEFT) {
                connector.setXShift(x);
            }
        }
    }

    /**
     * Return the VexFlow Stave corresponding to this graphicalMeasure
     * @returns {VF.Stave}
     */
    public getVFStave(): VF.Stave {
        return this.stave;
    }

    /**
     * After re-running the formatting on the VexFlow Stave, update the
     * space needed by Instructions (in VexFlow: StaveModifiers)
     */
    protected updateInstructionWidth(): void {
        this.scaleStaveModifiers();
        let vfBeginInstructionsWidth: number = 0;
        let vfEndInstructionsWidth: number = 0;
        const modifiers: VF.StaveModifier[] = this.stave.getModifiers();
        for (const mod of modifiers) {
            if (mod.getPosition() === StavePositionEnum.BEGIN) {  //VF.StaveModifier.Position.BEGIN) {
                vfBeginInstructionsWidth += mod.getWidth() + mod.getPadding(undefined);
            } else if (mod.getPosition() === StavePositionEnum.END) { //VF.StaveModifier.Position.END) {
                vfEndInstructionsWidth += mod.getWidth() + mod.getPadding(undefined);
            }
        }

        this.beginInstructionsWidth = (vfBeginInstructionsWidth ?? 0) / unitInPixels;
        this.endInstructionsWidth = (vfEndInstructionsWidth ?? 0) / unitInPixels;
    }

    public addStaveTie(stavetie: VF.StaveTie, graphicalTie: GraphicalTie): void {
        this.vfTies.push(stavetie);
        // a tie across a system break is added in two parts, the part in the first system first (layoutGraphicalTie())
        graphicalTie.vfTies.push(stavetie);
        graphicalTie.vfTie = graphicalTie.vfTies[0];
        // The tie's SVG group is named after its start note, so that the note finds it (VexFlowGraphicalNote.getTieSVGs()).
        //   Vexflow takes the id from the tie's first note, which the part of a tie continued in the next system doesn't have.
        (stavetie as any).setStartNoteId((graphicalTie.StartNote as VexFlowGraphicalNote)?.getSVGId());
    }
}

/** How much further repeat dots reach than at staff scale 1, see VexFlowMeasure.getRepeatDotsGrowth(). */
export interface RepeatDotsGrowth {
    /** A forward repeat's growth to the right. */
    forward: number;
    /** A backward repeat's growth to the left. */
    backward: number;
}

// Gives the position of the Stave - replaces the function get Position() in the description of class StaveModifier in vexflow.d.ts
// The latter gave an error because function cannot be defined in the class descriptions in vexflow.d.ts
export enum StavePositionEnum {
    LEFT = 1,
    RIGHT = 2,
    ABOVE = 3,
    BELOW = 4,
    BEGIN = 5,
    END = 6
}

/** The room reserved for a beam between staves (see VexFlowMeasure.reserveCrossStaffBeamSpace()), relative to the stafflines. */
class CrossStaffBeamRoom {
    public upperLine: StaffLine;
    public lowerLine: StaffLine;
    /** From where to where (x) the room is reserved, relative to the stafflines. */
    public start: number;
    public end: number;
    /** The reserved bottom line value of the upper staff and sky line value of the lower one. */
    public bottom: number;
    public sky: number;

    constructor(upperLine: StaffLine, lowerLine: StaffLine, start: number, end: number, bottom: number, sky: number) {
        this.upperLine = upperLine;
        this.lowerLine = lowerLine;
        this.start = start;
        this.end = end;
        this.bottom = bottom;
        this.sky = sky;
    }

    /** Whether nothing was placed between the staves where the beam is since its room was reserved: below the upper staff,
     *  where the bottom line is still the reserved one, and above the lower staff. The beam can then go midway between them. */
    public isFree(): boolean {
        const tolerance: number = 0.01;
        return this.upperLine.SkyBottomLineCalculator.getBottomLineMaxInRange(this.start, this.end) <= this.bottom + tolerance &&
            this.lowerLine.SkyBottomLineCalculator.getSkyLineMinInRange(this.start, this.end) >= this.sky - tolerance;
    }
}
