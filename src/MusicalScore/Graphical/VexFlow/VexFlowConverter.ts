import Vex from "vexflow";
import VF = Vex.Flow;
import {ClefEnum} from "../../VoiceData/Instructions/ClefInstruction";
import {ClefInstruction} from "../../VoiceData/Instructions/ClefInstruction";
import {Pitch} from "../../../Common/DataObjects/Pitch";
import {Fraction} from "../../../Common/DataObjects/Fraction";
import {RhythmInstruction} from "../../VoiceData/Instructions/RhythmInstruction";
import {RhythmSymbolEnum} from "../../VoiceData/Instructions/RhythmInstruction";
import {KeyInstruction} from "../../VoiceData/Instructions/KeyInstruction";
import {KeyEnum} from "../../VoiceData/Instructions/KeyInstruction";
import {AccidentalEnum} from "../../../Common/DataObjects/Pitch";
import {NoteEnum} from "../../../Common/DataObjects/Pitch";
import {VexFlowGraphicalNote} from "./VexFlowGraphicalNote";
import { TabRhythmDot } from "./TabRhythmDot";
import {GraphicalNote} from "../GraphicalNote";
import {SystemLinesEnum} from "../SystemLinesEnum";
import {FontStyles} from "../../../Common/Enums/FontStyles";
import {Fonts} from "../../../Common/Enums/Fonts";
import {OutlineAndFillStyleEnum, OUTLINE_AND_FILL_STYLE_DICT} from "../DrawingEnums";
import { log } from "../../../Common/Logging";
import { ArticulationEnum, StemDirectionType, VoiceEntry } from "../../VoiceData/VoiceEntry";
import { Articulation } from "../../VoiceData/Articulation";
import { SystemLinePosition } from "../SystemLinePosition";
import { GraphicalVoiceEntry } from "../GraphicalVoiceEntry";
import { OrnamentEnum, OrnamentContainer } from "../../VoiceData/OrnamentContainer";
import { Notehead, NoteHeadShape } from "../../VoiceData/Notehead";
import { unitInPixels } from "./VexFlowMusicSheetDrawer";
import { EngravingRules } from "../EngravingRules";
import { Note, TremoloBetweenNotes, TremoloInfo } from "../../../MusicalScore/VoiceData/Note";
import StaveNote = VF.StaveNote;
import { ArpeggioType } from "../../VoiceData/Arpeggio";
import { TabNote } from "../../VoiceData/TabNote";
import { SourceStaffEntry } from "../../VoiceData/SourceStaffEntry";
import { PlacementEnum } from "../../VoiceData/Expressions/AbstractExpression";
import { GraphicalStaffEntry } from "../GraphicalStaffEntry";
import { GraphicalLyricEntry } from "../GraphicalLyricEntry";
import { GraphicalMeasure } from "../GraphicalMeasure";
import { Staff } from "../../VoiceData/Staff";
import { VexFlowStaffEntry } from "./VexFlowStaffEntry";
import { CollectionUtil } from "../../../Util/CollectionUtil";
import { VexFlowStaffScale } from "./VexFlowStaffScale";

/**
 * Helper class, which contains static methods which actually convert
 * from OSMD objects to VexFlow objects.
 */
export class VexFlowConverter {
    /** Sets VexFlow's page-wide settings to the given rules: the scale of the note glyphs (VexFlowDefaultNotationFontScale), the
     *  widths of the staff lines and the stems, and the font of the glyphs (DefaultVexFlowNoteFont, from VexFlow 3 on).
     *  VexFlow has them once per page (Vex.Flow.*), shared by all OSMD instances, and reads them when notes and staves are created,
     *  formatted and drawn. So every OSMD instance sets them before it creates its graphical sheet, before each layout and before
     *  it draws: otherwise an instance would use the values of the instance rendered before it (or VexFlow's defaults).
     */
    public static applyRulesToVexFlow(rules: EngravingRules): void {
        const flow: any = Vex.Flow;
        // the font of the glyphs: every value sets its stack (also Bravura, after another instance set Gonville).
        //   VexFlow 1.x has one font and no font stacks (no Vex.Flow.Fonts).
        const fonts: any = flow.Fonts;
        if (fonts) {
            switch (rules.DefaultVexFlowNoteFont?.toLowerCase()) {
                case "gonville":
                    flow.DEFAULT_FONT_STACK = [fonts.Gonville, fonts.Bravura, fonts.Custom];
                    break;
                case "petaluma":
                    flow.DEFAULT_FONT_STACK = [fonts.Petaluma, fonts.Gonville, fonts.Bravura];
                    break;
                default: // Bravura, VexFlow's default from 3.0 on (more cursive, bold)
                    flow.DEFAULT_FONT_STACK = [fonts.Bravura, fonts.Gonville, fonts.Custom];
            }
        }
        // sizing defaults in VexFlow
        flow.STAVE_LINE_THICKNESS = rules.StaffLineWidth * unitInPixels;
        flow.STEM_WIDTH = rules.StemWidth * unitInPixels;
        // sets scale/size of notes/rest notes:
        flow.DEFAULT_NOTATION_FONT_SCALE = rules.VexFlowDefaultNotationFontScale; // default 39
        flow.DEFAULT_TAB_FONT_SCALE = rules.VexFlowDefaultTabFontScale; // default 39 // TODO doesn't seem to do anything
    }

    /**
     * Mapping from numbers of alterations on the key signature to major keys
     * @type {[alterationsNo: number]: string; }
     */
    private static majorMap: {[_: number]: string } = {
        "-1": "F", "-2": "Bb", "-3": "Eb", "-4": "Ab", "-5": "Db", "-6": "Gb", "-7": "Cb", "-8": "Fb",
        "0": "C", "1": "G", "2": "D", "3": "A", "4": "E", "5": "B", "6": "F#", "7": "C#", "8": "G#"
    };
    /**
     * Mapping from numbers of alterations on the key signature to minor keys
     * @type {[alterationsNo: number]: string; }
     */
    private static minorMap: {[_: number]: string } = {
        "-1": "D", "-2": "G", "-3": "C", "-4": "F", "-5": "Bb", "-6": "Eb", "-7": "Ab", "-8": "Db",
        "0": "A", "1": "E", "2": "B", "3": "F#", "4": "C#", "5": "G#", "6": "D#", "7": "A#", "8": "E#"
    };

    /**
     * Convert a fraction to Vexflow string durations.
     * A duration like 5/16 (5 16th notes) can't be represented by a single (dotted) note,
     *   so we need to return multiple durations (e.g. for 5/16th ghost notes).
     * Currently, for a dotted quarter ghost note, we return a quarter and an eighth ghost note.
     *   We could return a dotted quarter instead, but then the code would need to distinguish between
     *   notes that can be represented as dotted notes and notes that can't, which would complicate things.
     *   We could e.g. add a parameter "allowSingleDottedNote" which makes it possible to return single dotted notes instead.
     * But currently, this is only really used for Ghost notes, so it doesn't make a difference visually.
     *   (for other uses like StaveNotes, we calculate the dots separately)
     * @param fraction a fraction representing the duration of a note
     * @returns {string[]} Vexflow note type strings (e.g. "h" = half note)
     */
    public static durations(fraction: Fraction, isTuplet: boolean): string[] {
        const durations: string[] = [];
        const remainingFraction: Fraction = fraction.clone();
        while (remainingFraction.RealValue > 0.0001) { // essentially > 0, but using a small delta to prevent infinite loop
            const dur: number = remainingFraction.RealValue;
            // TODO consider long (dur=4) and maxima (dur=8), though Vexflow doesn't seem to support them
            if (dur >= 2) { // Breve
                durations.push("1/2");
                remainingFraction.Sub(new Fraction(2, 1));
            } else if (dur >= 1) {
                durations.push("w");
                remainingFraction.Sub(new Fraction(1, 1));
            } else if (dur < 1 && dur >= 0.5) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.5) {
                    return ["w"];
                } else {
                    durations.push("h");
                    remainingFraction.Sub(new Fraction(1, 2));
                }
            } else if (dur < 0.5 && dur >= 0.25) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.25) {
                    return ["h"];
                } else {
                    durations.push("q");
                    remainingFraction.Sub(new Fraction(1, 4));
                }
            } else if (dur < 0.25 && dur >= 0.125) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.125) {
                    return ["q"];
                } else {
                    durations.push("8");
                    remainingFraction.Sub(new Fraction(1, 8));
                }
            } else if (dur < 0.125 && dur >= 0.0625) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.0625) {
                    return ["8"];
                } else {
                    durations.push("16");
                    remainingFraction.Sub(new Fraction(1, 16));
                }
            } else if (dur < 0.0625 && dur >= 0.03125) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.03125) {
                    return ["16"];
                } else {
                    durations.push("32");
                    remainingFraction.Sub(new Fraction(1, 32));
                }
            } else if (dur < 0.03125 && dur >= 0.015625) {
                // change to the next higher straight note to get the correct note display type
                if (isTuplet && dur > 0.015625) {
                    return ["32"];
                } else {
                    durations.push("64");
                    remainingFraction.Sub(new Fraction(1, 64));
                }
            } else {
                if (isTuplet) {
                    return ["64"];
                } else {
                    durations.push("128");
                    remainingFraction.Sub(new Fraction(1, 128));
                }
            }
        }
        //   if (isTuplet) {
        //     dots = 0; // TODO (different) calculation?
        //   } else {
        //     dots = fraction.calculateNumberOfNeededDots();
        //   }
        return durations;
    }

    /**
     * Takes a Pitch and returns a string representing a VexFlow pitch,
     * which has the form "b/4", plus its alteration (accidental)
     * @param pitch
     * @returns {string[]}
     */
    public static pitch(pitch: Pitch, isRest: boolean, clef: ClefInstruction,
                        notehead: Notehead = undefined, octaveOffsetGiven: number = undefined): [string, string, ClefInstruction] {
        //FIXME: The octave seems to need a shift of three?
        //FIXME: Also rests seem to use different offsets depending on the clef.
        let octaveOffset: number = octaveOffsetGiven;
        if (octaveOffsetGiven === undefined) {
            octaveOffset = 3;
        }
        if (isRest && octaveOffsetGiven === undefined) {
            octaveOffset = 0;
            if (clef.ClefType === ClefEnum.F) {
                octaveOffset = 2;
            }
            if (clef.ClefType === ClefEnum.C) {
                octaveOffset = 2;
            }
            // TODO the pitch for rests will be the start position, for eights rests it will be the bottom point
            // maybe we want to center on the display position instead of having the bottom there?
        }
        const fund: string = NoteEnum[pitch.FundamentalNote].toLowerCase();
        const acc: string = Pitch.accidentalVexflow(pitch.Accidental);
        const octave: number = pitch.Octave - clef.OctaveOffset + octaveOffset;
        let noteheadCode: string = "";
        if (notehead) {
            noteheadCode = this.NoteHeadCode(notehead);
        }
        return [fund + "n/" + octave + noteheadCode, acc, clef];
    }

    public static restToNotePitch(pitch: Pitch, clefType: ClefEnum): Pitch {
        let octave: number = pitch.Octave;
        // offsets see pitch()
        switch (clefType) {
            case ClefEnum.C:
            case ClefEnum.F: {
                octave += 2;
                break;
            }
            case ClefEnum.G:
            default:
        }

        return new Pitch(pitch.FundamentalNote, octave, AccidentalEnum.NONE);
    }

    /** returns the Vexflow code for a note head. Some are still unsupported, see Vexflow/tables.js */
    public static NoteHeadCode(notehead: Notehead): string {
        const codeStart: string = "/";
        const codeFilled: string = notehead.Filled ? "2" : "1"; // filled/unfilled notehead code in most vexflow glyphs
        switch (notehead.Shape) {
            case NoteHeadShape.NORMAL:
                return "";
            case NoteHeadShape.NONE:
                return ""; // none noteheads are invisible, handled via transparency
            case NoteHeadShape.DIAMOND:
                return codeStart + "D" + codeFilled;
            case NoteHeadShape.TRIANGLE:
                return codeStart + "T" + codeFilled;
            case NoteHeadShape.TRIANGLE_INVERTED:
                return codeStart + "TI";
            case NoteHeadShape.X:
                return codeStart + "X" + codeFilled;
            case NoteHeadShape.CIRCLEX:
                return codeStart + "X3";
            case NoteHeadShape.RECTANGLE:
                return codeStart + "R" + codeFilled;
            case NoteHeadShape.SQUARE:
                return codeStart + "S" + codeFilled;
            case NoteHeadShape.SLASH:
                return ""; // slash is specified at end of duration string in Vexflow
            default:
                return "";
        }
    }

    public static GhostNotes(frac: Fraction): VF.GhostNote[] {
        // Fill the gap with a single ghost note whose ticks exactly match it. A gap can be a
        // tuplet member (e.g. a triplet eighth = 1/12), which is not a dyadic fraction and so
        // can't be represented exactly by standard note-value rests: decomposing it overshoots
        // (1/12 -> 1/16 + 1/64 + 1/128) and drifts the voice's accumulated ticks, breaking
        // vertical alignment with simultaneous notes in other voices (e.g. cross-staff tuplets).
        // Setting the ticks directly as an exact rational keeps the voice's resolution multiplier correct.
        const ghostNote: VF.GhostNote = new VF.GhostNote({
            duration: VexFlowConverter.durations(frac, true)[0],
        });
        // ticks = frac * VF.RESOLUTION, kept as an exact rational via VF.Fraction
        // (e.g. 1/12 -> 16384/12 -> 4096/3) so the voice's resolution multiplier stays correct.
        // Fraction keeps the whole part apart (WholeValue), so a gap of a whole note or more needs the expanded numerator.
        const vfTicks: VF.Fraction = ghostNote.getTicks();
        vfTicks.numerator = frac.GetExpandedNumerator() * VF.RESOLUTION;
        vfTicks.denominator = frac.Denominator;
        vfTicks.simplify();
        return [ghostNote];
    }

    /**
     * Adds an accidental to the key (note) of the given index of a VexFlow note.
     * @param inParentheses Draw the accidental in parentheses (a cautionary accidental).
     *   For an accidental made of two signs, only the one next to the notehead gets them,
     *   as VexFlow draws parentheses around a single accidental sign.
     */
    private static addAccidental(vfnote: VF.StaveNote, index: number, type: string, inParentheses: boolean = false): void {
        const accidental: VF.Accidental = new VF.Accidental(type);
        if (inParentheses) {
            // setAsCautionary() also makes the accidental smaller (font_scale 28 instead of 38).
            //   An accidental in parentheses keeps the size of the note's other accidentals.
            const fontScale: number = (accidental as any).render_options.font_scale;
            accidental.setAsCautionary();
            (accidental as any).render_options.font_scale = fontScale;
            (accidental as any).reset(); // recreate the accidental and parentheses glyphs with the font scale
        }
        // for grace notes, this makes the accidental smaller, including its parentheses (Accidental.setNote())
        vfnote.addAccidental(index, accidental);
    }

    /**
     * Whether a rest that is moved above (or below) the notes of the other voices of its staff entry would be moved towards
     * the staff of a note's voice, i.e. past a cross-staff note from that staff. MusicXML files usually number the voices of a part
     * with several staves by staff: 1-4 on the upper staff, 5-8 on the lower one, so voices 1 and 5 are the upper voices.
     * E.g. the notes of voice 1 that reach down into the lower staff are above the lower staff's voice 5,
     * so voice 5's rest doesn't go above them, between the staves. Neither does voice 2's rest go below the notes of voice 5
     * that reach up into the upper staff.
     * @param restVoiceId the voice of the rest
     * @param noteVoiceId the voice of a note in the rest's staff entry
     * @param restAbove whether the rest is moved above the other voices' notes (upper voice), or else below them
     * @param numberOfStaves the number of staves of the part
     * @returns true if the note's voice belongs to another staff of the part, on the side the rest would be moved to
     */
    private static restMovesTowardsStaffOfVoice(restVoiceId: number, noteVoiceId: number, restAbove: boolean, numberOfStaves: number): boolean {
        const restVoiceStaffIndex: number = Math.floor((restVoiceId - 1) / 4);
        const noteVoiceStaffIndex: number = Math.floor((noteVoiceId - 1) / 4);
        const isStaffIndex: (index: number) => boolean = (index: number): boolean => index >= 0 && index < numberOfStaves; // false for NaN
        if (!isStaffIndex(restVoiceStaffIndex) || !isStaffIndex(noteVoiceStaffIndex) || noteVoiceStaffIndex === restVoiceStaffIndex) {
            return false; // same staff, or voice numbers that don't follow the numbering by staff
        }
        return (noteVoiceStaffIndex < restVoiceStaffIndex) === restAbove;
    }

    /**
     * Whether a note sounds in the middle half of its measure (from a quarter to three quarters of the measure's duration),
     * where a rest centered in the measure is drawn. A note at the start or end of the measure is too far from the rest
     * to collide with it.
     * @param note the note
     * @param measureDuration the duration of the measure, in whole notes
     * @returns true if the note starts or still sounds there
     */
    private static soundsInMiddleOfMeasure(note: GraphicalNote, measureDuration: number): boolean {
        const start: number = note.sourceNote.ParentVoiceEntry.Timestamp.RealValue;
        const end: number = start + note.sourceNote.Length.RealValue;
        return start < measureDuration * 0.75 && end > measureDuration * 0.25;
    }

    /** The middle line of a 5-line staff in VexFlow's line numbers (bottom line 1, top line 5, the spaces between at .5),
     *  where the key "b/4" places a rest (rests get no clef).
     */
    private static readonly RestMiddleLine: number = 3;

    /**
     * How far each rest glyph reaches above and below the line VexFlow places it at (in line distances; VexFlow's
     * line_above and line_below for the quarter and shorter rests), by VexFlow duration. A half rest sits on its line,
     * a whole rest hangs from it.
     */
    private static readonly RestExtents: { [duration: string]: { above: number, below: number } } = {
        "w": { above: 0, below: 0.5 },
        "h": { above: 0.5, below: 0 },
        "q": { above: 1.5, below: 1.5 },
        "8": { above: 1, below: 1 },
        "16": { above: 1, below: 2 },
        "32": { above: 2, below: 2 },
        "64": { above: 2, below: 3 },
        "128": { above: 3, below: 3 },
    };

    /**
     * Finds what a rest of one of several voices in a staff has to make room for: whether another voice of the staff is
     * present during the rest, and which notes of the other voices are next to it.
     * When the other voice rests at the same time for the same duration, the two voices share the rest (Behind Bars p. 37):
     * that doesn't count as present, so both rests stay in the middle of the staff, drawn on top of each other.
     * @param rest the rest
     * @param gve the rest's voice entry
     * @param centeredInMeasure whether the rest is a measure rest drawn in the middle of the measure: it is then next to the notes
     *  that sound in the middle half of the measure (see soundsInMiddleOfMeasure()), else next to the notes of its staff entry
     * @returns whether another voice is present, the visible notes next to the rest, and whether a cross-staff note was left out
     *  of them (see restMovesTowardsStaffOfVoice())
     */
    private static otherVoicesNextToRest(rest: GraphicalNote, gve: GraphicalVoiceEntry, centeredInMeasure: boolean):
        { otherVoicePresent: boolean, notesToAvoid: GraphicalNote[], crossStaffNoteLeftOut: boolean } {
        const result: { otherVoicePresent: boolean, notesToAvoid: GraphicalNote[], crossStaffNoteLeftOut: boolean } =
            { otherVoicePresent: false, notesToAvoid: [], crossStaffNoteLeftOut: false };
        const measure: GraphicalMeasure = gve.parentStaffEntry.parentMeasure;
        const measureDuration: number = measure.parentSourceMeasure.Duration.RealValue;
        const restVoiceId: number = gve.parentVoiceEntry.ParentVoice.VoiceId;
        const isUpperVoiceRest: boolean = restVoiceId === 1 || restVoiceId === 5;
        const numberOfStaves: number = rest.sourceNote.ParentStaff.ParentInstrument.Staves.length;
        const restStart: number = gve.parentVoiceEntry.Timestamp.RealValue;
        const restLength: number = rest.sourceNote.Length.RealValue;
        // a centered measure rest is drawn for the whole measure
        const spanStart: number = centeredInMeasure ? 0 : restStart;
        const spanEnd: number = centeredInMeasure ? Math.max(measureDuration, restStart + restLength) : restStart + restLength;
        for (const staffEntry of measure.staffEntries) {
            for (const otherGve of staffEntry.graphicalVoiceEntries) {
                const voiceId: number = otherGve.parentVoiceEntry.ParentVoice.VoiceId;
                if (voiceId === restVoiceId) {
                    continue;
                }
                const start: number = otherGve.parentVoiceEntry.Timestamp.RealValue;
                for (const otherNote of otherGve.notes) {
                    const length: number = otherNote.sourceNote.Length.RealValue;
                    if (!otherNote.sourceNote.isVisible() || start >= spanEnd || start + length <= spanStart) {
                        continue;
                    }
                    if (otherNote.sourceNote.isRest()) {
                        if (start !== restStart || length !== restLength) {
                            result.otherVoicePresent = true; // a rest of another duration: the two are drawn apart
                        }
                        continue;
                    }
                    result.otherVoicePresent = true;
                    const isNextToRest: boolean = centeredInMeasure ?
                        VexFlowConverter.soundsInMiddleOfMeasure(otherNote, measureDuration) :
                        staffEntry === gve.parentStaffEntry;
                    if (!isNextToRest) {
                        continue;
                    }
                    // A cross-staff note doesn't move the rest towards the staff of its voice (see restMovesTowardsStaffOfVoice()).
                    //   Like in MuseScore, the rest stays at its position then, and VexFlow's StaveNote.format() still moves it
                    //   a line away if it overlaps the note.
                    if (VexFlowConverter.restMovesTowardsStaffOfVoice(restVoiceId, voiceId, isUpperVoiceRest, numberOfStaves)) {
                        result.crossStaffNoteLeftOut = true;
                        continue;
                    }
                    result.notesToAvoid.push(otherNote);
                }
            }
        }
        return result;
    }

    /**
     * The line for a rest of one of several voices in a 5-line staff, while another voice is present.
     * Like in Behind Bars (pp. 35-37) and MuseScore, the rest of an upper voice goes above the middle of the staff and the rest
     * of a lower voice below it, by EngravingRules.MultiVoiceRestOffset (a line distance), and it only moves further out,
     * by whole line distances, until it is clear of the other voices' notes next to it (EngravingRules.MultiVoiceRestMinDistanceToNotes).
     * So the rest stays in the same position relative to the staff lines: a half rest sits on a line and a whole rest hangs from one,
     * off one, either could be taken for the other. Past the outer staff line, a half or whole rest gets a ledger line (see NoteHead in
     * VexFlowPatch).
     * @param restExtent how far the rest glyph reaches above and below its line, see RestExtents
     * @param isUpperVoiceRest whether the rest goes above the other voices' notes, or else below them
     * @param offset how many line distances the rest moves from the middle line to its side, without notes in the way
     *  (usually EngravingRules.MultiVoiceRestOffset)
     * @param notesToAvoid the visible notes of the other voices that the rest is next to
     * @param rules the engraving rules
     * @returns the line in VexFlow's line numbers: 1 is the bottom line, 5 the top line, 0 the first ledger line below the staff
     */
    private static lineOfRest(restExtent: { above: number, below: number }, isUpperVoiceRest: boolean, offset: number,
        notesToAvoid: GraphicalNote[], rules: EngravingRules): number {
        const direction: number = isUpperVoiceRest ? 1 : -1;
        const stemTowardsRest: StemDirectionType = isUpperVoiceRest ? StemDirectionType.Up : StemDirectionType.Down;
        const minDistance: number = rules.MultiVoiceRestMinDistanceToNotes + Math.ceil(rules.RestCollisionYPadding) * 0.5;
        const noteheadHalfHeight: number = 0.5;
        const stemLength: number = 3.5; // VexFlow's default (Stem.HEIGHT), in line distances
        // how far the rest glyph reaches from its line towards the notes
        const restExtentTowardsNotes: number = isUpperVoiceRest ? restExtent.below : restExtent.above;
        // the rest's line on its side of the middle line, without notes in the way
        let line: number = VexFlowConverter.RestMiddleLine + direction * offset;
        for (const note of notesToAvoid) {
            const vfpitch: [string, string, ClefInstruction] = (note as VexFlowGraphicalNote).vfpitch;
            if (!vfpitch) {
                continue;
            }
            const noteLine: number = VF.keyProperties(vfpitch[0], VexFlowConverter.Clef(vfpitch[2]).type, {}).line;
            // unfortunately, we don't have functional note bounding boxes at this point,
            //   so we have to infer the note positions and sizes manually.
            let noteExtent: number = noteheadHalfHeight;
            const voiceEntry: VoiceEntry = note.parentVoiceEntry.parentVoiceEntry;
            if (voiceEntry.WantedStemDirection === stemTowardsRest) {
                noteExtent = stemLength;
                if (note.sourceNote.NoteBeam) {
                    noteExtent += 1; // the stems of beamed notes can be longer, see the note on beams in StaveNote()
                }
            }
            const nearestLine: number = noteLine + direction * (noteExtent + minDistance + restExtentTowardsNotes);
            line = isUpperVoiceRest ? Math.max(line, Math.ceil(nearestLine)) : Math.min(line, Math.floor(nearestLine));
        }
        return line;
    }

    /**
     * Convert a GraphicalVoiceEntry to a VexFlow StaveNote
     * @param gve the GraphicalVoiceEntry which can hold a note or a chord on the staff belonging to one voice
     * @returns {VF.StaveNote}
     */
    public static StaveNote(gve: GraphicalVoiceEntry): VF.StaveNote {
        // if (gve.octaveShiftValue !== OctaveEnum.NONE) { // gves with accidentals in octave shift brackets can be unsorted
        gve.sortForVexflow(); // also necessary for some other cases, see test_sorted_notes... sample
        //   sort and reverse replace the array anyways, so we might as well directly sort them reversely for now.
        //   otherwise we should copy the array first
        //   another alternative: don't sort gve notes, instead collect and sort tickables in an array,
        //     then iterate over the array by addTickable() in VexFlowMeasure.graphicalMeasureCreatedCalculations()
        const notes: GraphicalNote[] = gve.notes;
        // for (const note of gve.notes) { // debug
        //     const pitch: Pitch = note.sourceNote.Pitch;
        //     console.log('note: ' + pitch?.ToString() + ', halftone: ' + pitch?.getHalfTone());
        // }
        const rules: EngravingRules = gve.parentStaffEntry.parentMeasure.parentSourceMeasure.Rules;

        const baseNote: GraphicalNote = notes[0];
        let keys: string[] = [];
        const accidentals: string[] = [];
        const baseNoteLength: Fraction = baseNote.graphicalNoteLength;
        const isTuplet: boolean = baseNote.sourceNote.NoteTuplet !== undefined;
        const durations: string[] = VexFlowConverter.durations(baseNoteLength, isTuplet);
        let duration: string = durations[0];
        if (baseNote.sourceNote.TypeLength !== undefined &&
            baseNote.sourceNote.TypeLength !== baseNoteLength &&
            baseNote.sourceNote.TypeLength.RealValue !== 0) {
            duration = VexFlowConverter.durations(baseNote.sourceNote.TypeLength, isTuplet)[0];
            // Every chord member contributes to numDots below, so use the written dots for all of them.
            for (const note of notes) {
                note.numberOfDots = note.sourceNote.DotsXml;
            }
        }
        let vfClefType: string = undefined;
        let numDots: number = baseNote.numberOfDots;
        let alignCenter: boolean = false;
        let xShift: number = 0;
        let isRest: boolean = false;
        let restStaysOnLine: boolean = false;
        let restKeepsVexFlowShift: boolean = false;
        let restYPitch: Pitch;
        for (const note of notes) {
            if (numDots < note.numberOfDots) {
                numDots = note.numberOfDots;
            }

            // if it is a rest:
            if (note.sourceNote.isRest()) {
                isRest = true;
                if (note.sourceNote.Pitch) {
                    const restVfPitch: [string, string, ClefInstruction] = (note as VexFlowGraphicalNote).vfpitch;
                    keys = [restVfPitch[0]];
                    break;
                } else {
                    keys = ["b/4"]; // default placement

                    // pause rest encircled by two beamed notes: place rest just below previous note
                    const pauseVoiceEntry: VoiceEntry = note.parentVoiceEntry?.parentVoiceEntry;
                    if (pauseVoiceEntry) {
                        const neighborGSEs: GraphicalStaffEntry[] = note.parentVoiceEntry?.parentStaffEntry.parentMeasure.staffEntries;
                        let previousVoiceEntry: VoiceEntry, followingVoiceEntry: VoiceEntry;
                        let pauseVEIndex: number = -1;
                        for (let i: number = 0; i < neighborGSEs.length; i++) {
                            if (neighborGSEs[i]?.graphicalVoiceEntries[0]?.parentVoiceEntry === pauseVoiceEntry) {
                                pauseVEIndex = i;
                                break;
                            }
                        }
                        if (pauseVEIndex >= 1 && (neighborGSEs.length - 1) >= (pauseVEIndex + 1)) {
                            previousVoiceEntry = neighborGSEs[pauseVEIndex - 1]?.graphicalVoiceEntries[0]?.parentVoiceEntry;
                            followingVoiceEntry = neighborGSEs[pauseVEIndex + 1]?.graphicalVoiceEntries[0]?.parentVoiceEntry;
                            if (previousVoiceEntry && followingVoiceEntry) {
                                const previousNote: Note = previousVoiceEntry.Notes[0];
                                const followingNote: Note = followingVoiceEntry.Notes[0];
                                if (previousNote.NoteBeam?.Notes.includes(followingNote)) {
                                    const previousNotePitch: Pitch = CollectionUtil.getLastElement(previousVoiceEntry.Notes).Pitch;
                                    const clef: ClefInstruction = (note as VexFlowGraphicalNote).Clef();
                                    const vfpitch: [string, string, ClefInstruction] = VexFlowConverter.pitch(
                                        VexFlowConverter.restToNotePitch(previousNotePitch.getTransposedPitch(-2), clef.ClefType),
                                        false, clef);
                                    keys = [vfpitch[0]];
                                }
                            }
                        }
                    }
                }
                // TODO do collision checking, place rest e.g. either below staff (A3, for stem direction below voice) or above (C5)
                // if it is a full measure rest:
                //   (a whole rest note signifies a whole measure duration, unless the time signature is longer than 4 quarter notes, e.g. 6/4 or 3/2.
                //   Note: this should not apply to most pickup measures, e.g. with an 8th pickup measure in a 3/4 time signature)
                // const measureDuration: number = note.sourceNote.SourceMeasure.Duration.RealValue;
                const isWholeMeasureRest: boolean = note.sourceNote.IsWholeMeasureRest ||
                    baseNoteLength.RealValue === note.sourceNote.SourceMeasure.ActiveTimeSignature.RealValue;
                if (isWholeMeasureRest) {
                    keys = ["d/5"];
                    if (gve.parentStaffEntry.parentMeasure.ParentStaff.StafflineCount <= 2) {
                        keys = ["b/4"]; // the line of a one-line staff, the top line of a 2-line staff (see VexFlowMeasure.setLineNumber())
                    }
                    duration = "w";
                    numDots = 0;
                    // If it's a whole rest we want it smack in the middle. Apparently there is still an issue in vexflow:
                    // https://github.com/0xfe/vexflow/issues/579 The author reports that he needs to add some negative x shift
                    // if the measure has no modifiers.
                    // Keep the rest at its time when a key inside the measure would collide with a centered rest.
                    const keyInMeasure: boolean = gve.parentStaffEntry.parentMeasure.staffEntries.some(
                        (entry: GraphicalStaffEntry) => (entry as VexFlowStaffEntry).vfKeys?.length > 0);
                    if (!keyInMeasure) {
                        alignCenter = true;
                        xShift = rules.WholeRestXShiftVexflow * unitInPixels; // TODO find way to make dependent on the modifiers
                        // affects VexFlowStaffEntry.calculateXPosition()
                    }
                }
                //If we have more than one visible voice entry, shift the rests so no collision occurs
                if (note.sourceNote.ParentStaff.Voices.length > 1) {
                    const restVoiceId: number = note.parentVoiceEntry.parentVoiceEntry.ParentVoice.VoiceId;
                    const isUpperVoiceRest: boolean = restVoiceId === 1 || restVoiceId === 5;
                    const restExtent: { above: number, below: number } = VexFlowConverter.RestExtents[duration];
                    if (restExtent && gve.parentStaffEntry.parentMeasure.ParentStaff.StafflineCount === 5) {
                        // A rest stays in the same position relative to the staff lines, see lineOfRest().
                        //   (Staves with another number of lines, and breve rests, keep the placement below.)
                        const otherVoices: { otherVoicePresent: boolean, notesToAvoid: GraphicalNote[], crossStaffNoteLeftOut: boolean } =
                            VexFlowConverter.otherVoicesNextToRest(note, gve, alignCenter);
                        if (otherVoices.otherVoicePresent) {
                            keys = ["b/4"]; // the middle line, see VexFlowConverter.RestMiddleLine
                            // A shorter rest next to a cross-staff note of the staff on its side stays in the middle, and StaveNote.format()
                            //   still moves it if it overlaps the note. A half or whole rest always stays on its side of the middle line.
                            restKeepsVexFlowShift = otherVoices.crossStaffNoteLeftOut && duration !== "h" && duration !== "w";
                            const offset: number = restKeepsVexFlowShift ? 0 : Math.round(rules.MultiVoiceRestOffset);
                            note.lineShift = VexFlowConverter.lineOfRest(restExtent, isUpperVoiceRest, offset, otherVoices.notesToAvoid, rules) -
                                VexFlowConverter.RestMiddleLine;
                            restStaysOnLine = true;
                        }
                    } else {
                        const staffGves: GraphicalVoiceEntry[] = note.parentVoiceEntry.parentStaffEntry.graphicalVoiceEntries;
                        //Find all visible voice entries (don't want invisible rests/notes causing visible shift)
                        const lineShiftDirection: number = isUpperVoiceRest ? 1 : -1; // voice 1: put rest above (-y). other voices: below
                        const numberOfStaves: number = note.sourceNote.ParentStaff.ParentInstrument.Staves.length;
                        let maxHalftone: number;
                        let linesShift: number;
                        for (const staffGve of staffGves) {
                            for (const gveNote of staffGve.notes) {
                                if (gveNote === note || gveNote.sourceNote.isRest() || !gveNote.sourceNote.isVisible()) {
                                    continue;
                                }
                                // A cross-staff note doesn't move the rest towards the staff of its voice (see restMovesTowardsStaffOfVoice()).
                                const noteVoiceId: number = gveNote.parentVoiceEntry.parentVoiceEntry.ParentVoice.VoiceId;
                                if (VexFlowConverter.restMovesTowardsStaffOfVoice(restVoiceId, noteVoiceId, isUpperVoiceRest, numberOfStaves)) {
                                    continue;
                                }
                                // unfortunately, we don't have functional note bounding boxes at this point,
                                //   so we have to infer the note positions and sizes manually.
                                const wantedStemDirection: StemDirectionType = gveNote.parentVoiceEntry.parentVoiceEntry.WantedStemDirection;
                                const gveNotePitch: Pitch = gveNote.sourceNote.Pitch;
                                const noteHalftone: number = gveNotePitch.getHalfTone();
                                const newHigh: boolean = lineShiftDirection === 1 && noteHalftone > maxHalftone;
                                const newLow: boolean = lineShiftDirection === -1 && noteHalftone < maxHalftone;
                                if (!maxHalftone || newHigh || newLow) {
                                    maxHalftone = noteHalftone;
                                    linesShift = 0;
                                    // add stem length if necessary
                                    if (isUpperVoiceRest && wantedStemDirection === StemDirectionType.Up) {
                                        linesShift += 7; // rest should be above notes with up stem
                                    } else if (!isUpperVoiceRest && wantedStemDirection === StemDirectionType.Down) {
                                        linesShift += 7; // rest should be below notes with down stem
                                    } else if (isUpperVoiceRest) {
                                        linesShift += 1;
                                    } else {
                                        linesShift += 2;
                                    }
                                    if (!duration.includes("8")) { // except for 8th rests, rests are middle-aligned in vexflow (?)
                                        //linesShift += 3;
                                        if (wantedStemDirection === StemDirectionType.Up && lineShiftDirection === -1) {
                                            linesShift += 1; // quarter rests need a little more below upwards stems. over downwards stems it's fine.
                                        }
                                    }
                                    if (gveNote.sourceNote.NoteBeam) {
                                        linesShift += 1; // TODO this is of course rather a workaround, but the beams aren't completed yet here.
                                        // instead, we could calculate how many lines are between the notes of the beam,
                                        //   and which stem of which note is longer, so its rest needs that many lines more.
                                        //   this is more of "reverse engineering" or rather "advance engineering" the graphical notes,
                                        //   which are unfortunately not built/drawn yet here.
                                    }
                                    if (duration.includes("w")) {
                                        linesShift /= 2; // TODO maybe a different fix, whole notes may need another look
                                    }
                                    linesShift += (Math.ceil(rules.RestCollisionYPadding) * 0.5); // 0.5 is smallest unit
                                    linesShift *= lineShiftDirection;
                                    note.lineShift = linesShift;
                                }
                            }
                        }
                        if (maxHalftone > 0) {
                            let octaveOffset: number = 3;
                            const restClefInstruction: ClefInstruction = (note as VexFlowGraphicalNote).Clef();
                            switch (restClefInstruction.ClefType) {
                                case ClefEnum.F:
                                    octaveOffset = 5;
                                    break;
                                case ClefEnum.C:
                                    octaveOffset = 4;
                                    // if (restClefInstruction.Line == 4) // tenor clef quarter rests can be off
                                    break;
                                default:
                                    break;
                            }
                            restYPitch = Pitch.fromHalftone(maxHalftone);
                            keys = [VexFlowConverter.pitch(restYPitch, true, restClefInstruction, undefined, octaveOffset)[0]];
                        }
                    }
                }
                // vfClefType seems to be undefined for rest notes, but setting it seems to break rest positioning.
                // if (!vfClefType) {
                //     const clef = (note as VexFlowGraphicalNote).Clef();
                //     const vexClef: any = VexFlowConverter.Clef(clef);
                //     vfClefType = vexClef.type;
                // }
                break;
            }

            const pitch: [string, string, ClefInstruction] = (note as VexFlowGraphicalNote).vfpitch;
            keys.push(pitch[0]);
            accidentals.push(pitch[1]);
            if (!vfClefType) {
                const vfClef: {type: string, annotation: string} = VexFlowConverter.Clef(pitch[2]);
                vfClefType = vfClef.type;
            }
        }

        for (let i: number = 0, len: number = numDots; i < len; ++i) {
            duration += "d";
        }
        if (notes.length === 1 && notes[0].sourceNote.Notehead?.Shape === NoteHeadShape.SLASH) {
            //if there are multiple note heads, all of them will be slash note head if done like this
            //  -> see note_type = "s" below
            duration += "s"; // we have to specify a slash note head like this in Vexflow
        }
        if (isRest) {
            // "r" has to be put after the "d"s for rest notes.
            duration += "r";
        }

        let vfnote: VF.StaveNote;
        const vfnoteStruct: any = {
            align_center: alignCenter,
            auto_stem: true,
            clef: vfClefType,
            duration: duration,
            keys: keys,
            slash: gve.GraceSlash,
        };

        const firstNote: Note = gve.notes[0].sourceNote;
        if (firstNote.IsCueNote) {
            vfnoteStruct.glyph_font_scale = VF.DEFAULT_NOTATION_FONT_SCALE * VF.GraceNote.SCALE;
            vfnoteStruct.stroke_px = VF.GraceNote.LEDGER_LINE_OFFSET;
        }
        // notes on a scaled staff, see Note.getStaffScale() in the VexFlow patch
        const staffScale: number = gve.parentStaffEntry.parentMeasure.getStaffScale(rules);
        if (staffScale !== 1) {
            vfnoteStruct.staff_scale = staffScale;
            vfnoteStruct.glyph_font_scale = (vfnoteStruct.glyph_font_scale ?? VF.DEFAULT_NOTATION_FONT_SCALE) * staffScale;
            vfnoteStruct.stroke_px = (vfnoteStruct.stroke_px ?? (VF.StaveNote as any).DEFAULT_LEDGER_LINE_OFFSET) * staffScale;
        }

        if (gve.parentVoiceEntry.IsGrace || gve.notes[0].sourceNote.IsCueNote) {
            vfnote = new VF.GraceNote(vfnoteStruct);
        } else {
            vfnote = new VF.StaveNote(vfnoteStruct);
            (vfnote as any).stagger_same_whole_notes = rules.StaggerSameWholeNotes;
            //   it would be nice to only save this once, not for every note, but has to be accessible in stavenote.js
            const lyricsEntries: GraphicalLyricEntry[] = gve.parentStaffEntry.LyricsEntries;

            let nextOrCloseNoteHasLyrics: boolean = true;
            let extraExistingPadding: number = 0;
            if (lyricsEntries.length > 0 &&
                rules.RenderLyrics &&
                rules.LyricsUseXPaddingForLongLyrics
            ) { // if these conditions don't apply, we don't need the following calculation
                // don't add padding if next note or close note (within quarter distance) has no lyrics
                //   usually checking the last note is enough, but
                //   sometimes you get e.g. a 16th with lyrics, one without lyrics, then one with lyrics again,
                //   easily causing an overlap as well
                //   the overlap is fixed by measure elongation, but leads to huge measures (see EngravingRule MaximumLyricsElongationFactor)
                const startingGMeasure: GraphicalMeasure = gve.parentStaffEntry.parentMeasure;
                const startingSEIndex: number = startingGMeasure.staffEntries.indexOf(gve.parentStaffEntry);
                // const staffEntries: VoiceEntry[] = gve.parentVoiceEntry.ParentVoice.VoiceEntries;
                //   unfortunately the voice entries apparently don't include rests, so they would be ignored
                const staffEntriesToCheck: GraphicalStaffEntry [] = [];
                for (let seIndex: number = startingSEIndex + 1; seIndex < startingGMeasure.staffEntries.length; seIndex++) {
                    const se: GraphicalStaffEntry = startingGMeasure.staffEntries[seIndex];
                    if (se.graphicalVoiceEntries[0]) {
                        staffEntriesToCheck.push(se);
                    }
                }
                // // also check next measure:
                // //   problem: hard to get the next measure object here. (might need to put .nextMeasure into GraphicalMeasure)
                // const stafflineMeasures: GraphicalMeasure[] = startingGMeasure.ParentStaffLine.Measures;
                // const measureIndexInStaffline: number = stafflineMeasures.indexOf(startingGMeasure);
                // if (measureIndexInStaffline + 1 < stafflineMeasures.length) {
                //     const nextMeasure: GraphicalMeasure = stafflineMeasures[measureIndexInStaffline + 1];
                //     for (const se of nextMeasure.staffEntries) {
                //         staffEntriesToCheck.push(se);
                //     }
                // }
                let totalDistanceFromFirstNote: Fraction;
                let lastTimestamp: Fraction = gve.parentStaffEntry.relInMeasureTimestamp.clone();
                for (const currentSE of staffEntriesToCheck) {
                    const currentTimestamp: Fraction = currentSE.relInMeasureTimestamp.clone();
                    totalDistanceFromFirstNote = Fraction.minus(currentTimestamp, gve.parentVoiceEntry.Timestamp);
                    if (totalDistanceFromFirstNote.RealValue > 0.25) { // more than a quarter note distance: don't add padding
                        nextOrCloseNoteHasLyrics = false;
                        break;
                    }
                    if (currentSE.LyricsEntries.length > 0) {
                        // nextOrCloseNoteHasLyrics = true;
                        break;
                    }
                    const lastDistanceCovered: Fraction = Fraction.minus(currentTimestamp, lastTimestamp);
                    extraExistingPadding += lastDistanceCovered.RealValue * 32; // for every 8th note in between (0.125), we need around 4 padding less (*4*8)
                    lastTimestamp = currentTimestamp;
                }
                // if the for loop ends without breaking, we are at measure end and assume we need padding
            }
            if (rules.RenderLyrics &&
                rules.LyricsUseXPaddingForLongLyrics &&
                lyricsEntries.length > 0 &&
                nextOrCloseNoteHasLyrics) {
                // VexFlowPatch: add padding to the right for large lyrics,
                //   so that measure doesn't need to be enlarged too much for spacing

                let hasShortNotes: boolean = false;
                let padding: number = 0;
                for (const note of notes) {
                    if (note.sourceNote.Length.RealValue <= 0.125) { // 8th or shorter
                        hasShortNotes = true;
                        // if (note.sourceNote.Length.RealValue <= 0.0625) { // 16th or shorter
                        //     padding += 0.0; // unnecessary by now. what rather needs more padding is eighth notes now.
                        // }
                        break;
                    }
                }

                let addPadding: boolean = false;
                const widthThreshold: number = rules.LyricsXPaddingWidthThreshold;
                // check if we need padding because next staff entry also has long lyrics or it's the last note in the measure
                const currentStaffEntry: GraphicalStaffEntry = gve.parentStaffEntry;
                const measureStaffEntries: GraphicalStaffEntry[] = currentStaffEntry.parentMeasure.staffEntries;
                const currentStaffEntryIndex: number = measureStaffEntries.indexOf(currentStaffEntry);
                const isLastNoteInMeasure: boolean = currentStaffEntryIndex === measureStaffEntries.length - 1;
                // each verse has its own syllable here, and a later verse's syllable can be longer than the first verse's,
                //   so take the padding the widest-reaching verse needs, not the first one above the threshold.
                for (const lyricsEntry of lyricsEntries) {
                    // letters like i and l take less space, so we should use the visual width and not number of characters
                    let currentLyricsWidth: number = lyricsEntry.GraphicalLabel.PositionAndShape.Size.width;
                    if (lyricsEntry.hasDashFromLyricWord()) {
                        currentLyricsWidth += 0.5 * staffScale;
                    }
                    if (currentLyricsWidth > widthThreshold) {
                        // if (currentLyricsWidth > 4) {
                        //     padding *= 1.15; // only maybe needed if LyricsXPaddingFactorForLongLyrics < 1
                        // }
                        let verseExistingPadding: number = extraExistingPadding;
                        // The regular reduction compensates for the natural buffer between the last note
                        // and the bar line. If this lyric is a multi-syllable mid-word continuation
                        // (a dash trails to the next syllable in the next measure), that buffer is much
                        // smaller — the next measure's first note has a syllable + dash glyph right at
                        // its start. Use a smaller reduction (LyricsXPaddingReductionForLastNoteInMeasureCrossMeasureMidWord)
                        // to add some extra padding without over-padding.
                        const isCrossMeasureMidWord: boolean = isLastNoteInMeasure && lyricsEntry.hasDashFromLyricWord();
                        if (isLastNoteInMeasure) {
                            verseExistingPadding += isCrossMeasureMidWord
                                ? rules.LyricsXPaddingReductionForLastNoteInMeasureCrossMeasureMidWord
                                : rules.LyricsXPaddingReductionForLastNoteInMeasure;
                        }
                        if (!hasShortNotes) {
                            verseExistingPadding += rules.LyricsXPaddingReductionForLongNotes; // quarter or longer notes need less padding
                        }
                        if (rules.LyricsXPaddingForLastNoteInMeasure || !isLastNoteInMeasure) {
                            if (currentLyricsWidth > widthThreshold + verseExistingPadding) {
                                addPadding = true;
                                // we don't need to add the e.g. 1.2 we already get from measure end padding
                                // for last note in the measure, this is usually not necessary,
                                //   but in rare samples with quite long text on the last note it is.
                                padding = Math.max(padding, currentLyricsWidth - widthThreshold - verseExistingPadding);
                            }
                        }
                    }
                    // for situations unlikely to cause overlap we shouldn't add padding,
                    //   e.g. Brooke West sample (OSMD Function Test Chord Symbols) - width ~3.1 in measure 11 on 'ling', no padding needed.
                    //   though Beethoven - Geliebte has only 8ths in measure 2 and is still problematic,
                    //   so unfortunately we can't just check if the next note is 16th or less.
                }
                if (addPadding) {
                    (vfnote as any).paddingRight = 10 * rules.LyricsXPaddingFactorForLongLyrics * padding;
                }
            }
        }
        const lineShift: number = gve.notes[0].lineShift;
        if (lineShift !== 0) {
            vfnote.getKeyProps()[0].line += lineShift;
        }
        if (restStaysOnLine) {
            // The line is already clear of the other voices' notes. StaveNote.format() takes the voice added first for the upper one,
            //   and so e.g. moved voice 1's rest down, line by line with each format, below cross-staff notes of voice 5.
            //   Only a shorter rest next to a cross-staff note, which lineOfRest() leaves out, is still moved by it.
            if (!restKeepsVexFlowShift) {
                (vfnote as any).shiftRestVerticalDisabled = true;
            }
            // Recreate the notehead for the line: it is created with the note, before the line shift above, which so only
            //   takes effect if something else recreates the notehead later. (This also selects the rest glyph with a ledger line.)
            (vfnote as any).setKeyLine(0, vfnote.getKeyProps()[0].line);
        }
        // check for slash noteheads (among other noteheads)
        if (notes.length > 1) {
            // for a single note, we can use duration += "s" (see above).
            //   If we use the below solution for a single note as well, the notehead sometimes goes over the stem.
            for (let n: number = 0; n < notes.length; n++) {
                const note: VexFlowGraphicalNote = notes[n] as VexFlowGraphicalNote;
                if (note.sourceNote.Notehead?.Shape === NoteHeadShape.SLASH) {
                    (vfnote as any).note_heads[n].note_type = "s"; // slash notehead
                }
            }
        }

        // Annotate GraphicalNote with which line of the staff it appears on
        vfnote.getKeyProps().forEach(({ line }, i) => gve.notes[i].staffLine = line);

        if (rules.LedgerLineWidth || rules.LedgerLineStrokeStyle) {
            // FIXME should probably use vfnote.setLedgerLineStyle. this doesn't seem to do anything.
            // however, this is also set in VexFlowVoiceEntry.color() anyways.
            if (!((vfnote as any).ledgerLineStyle)) {
                (vfnote as any).ledgerLineStyle = {};
            }
            if (rules.LedgerLineWidth) {
                (vfnote as any).ledgerLineStyle.lineWidth = rules.LedgerLineWidth;
            }
            if (rules.LedgerLineStrokeStyle) {
                (vfnote as any).ledgerLineStyle.strokeStyle = rules.LedgerLineStrokeStyle;
            }
        }

        if (rules.ColoringEnabled) {
            const defaultColorStem: string = rules.DefaultColorStem;
            let stemColor: string = gve.parentVoiceEntry.StemColor;
            if (!stemColor && defaultColorStem) {
                stemColor = defaultColorStem;
            }
            const stemStyle: object = { fillStyle: stemColor, strokeStyle: stemColor };

            if (stemColor) {
                //gve.parentVoiceEntry.StemColor = stemColor; // this shouldn't be set by DefaultColorStem
                vfnote.setStemStyle(stemStyle);
                if (vfnote.flag && rules.ColorFlags) {
                    vfnote.setFlagStyle(stemStyle);
                }
            }
        }

        // a centred whole rest on a scaled staff, see centredRestScaleShift()
        if (alignCenter) {
            xShift -= VexFlowStaffScale.centredRestScaleShift(vfnote);
        }
        vfnote.x_shift = xShift;

        if (gve.parentVoiceEntry.IsGrace && gve.notes[0].sourceNote.NoteBeam) {
            // Vexflow seems to have issues with wanted stem direction for beamed grace notes,
            // when the stem is connected to a beamed main note (e.g. Haydn Concertante bar 57)
            gve.parentVoiceEntry.WantedStemDirection = gve.notes[0].sourceNote.NoteBeam.Notes[0].ParentVoiceEntry.WantedStemDirection;
        }
        if (gve.parentVoiceEntry) {
            const wantedStemDirection: StemDirectionType = gve.parentVoiceEntry.WantedStemDirection;
            switch (wantedStemDirection) {
                case(StemDirectionType.Up):
                    vfnote.setStemDirection(VF.Stem.UP);
                    gve.parentVoiceEntry.StemDirection = StemDirectionType.Up;
                    break;
                case (StemDirectionType.Down):
                    vfnote.setStemDirection(VF.Stem.DOWN);
                    gve.parentVoiceEntry.StemDirection = StemDirectionType.Down;
                    break;
                default:
            }
        }

        // add accidentals
        for (let i: number = 0, len: number = notes.length; i < len; i += 1) {
            (notes[i] as VexFlowGraphicalNote).setIndex(vfnote, i);
            if (accidentals[i]) {
                // <accidental parentheses="yes"> or bracket="yes", e.g. a cautionary accidental.
                //   VexFlow has no brackets for accidentals, so bracketed ones are drawn in parentheses too.
                const sourceNote: Note = notes[i].sourceNote;
                const inParentheses: boolean = sourceNote.AccidentalParenthesesXml || sourceNote.AccidentalBracketXml;
                if (accidentals[i] === "sharp-sharp") { // two separate sharp signs, not the double-sharp cross
                    VexFlowConverter.addAccidental(vfnote, i, "#", inParentheses);
                    VexFlowConverter.addAccidental(vfnote, i, "#");
                } else if (accidentals[i] === "natural-sharp") { // natural sign, then sharp sign (the first accidental added is drawn next to the notehead)
                    VexFlowConverter.addAccidental(vfnote, i, "#", inParentheses);
                    VexFlowConverter.addAccidental(vfnote, i, "n");
                } else if (accidentals[i] === "natural-flat") { // natural sign, then flat sign
                    VexFlowConverter.addAccidental(vfnote, i, "b", inParentheses);
                    VexFlowConverter.addAccidental(vfnote, i, "n");
                } else if (accidentals[i] === "###") { // triple sharp
                    VexFlowConverter.addAccidental(vfnote, i, "##", inParentheses);
                    VexFlowConverter.addAccidental(vfnote, i, "#");
                } else if (accidentals[i] === "bbs") { // triple flat
                    VexFlowConverter.addAccidental(vfnote, i, "bb", inParentheses);
                    VexFlowConverter.addAccidental(vfnote, i, "b");
                } else {
                    VexFlowConverter.addAccidental(vfnote, i, accidentals[i], inParentheses); // normal accidental
                }
            }

            // add Tremolo strokes for single note tremolos
            //   (strokes for tremolos between two notes are drawn in VexFlowMusicSheetDrawer.drawTremolosBetweenNotes())
            const tremoloInfo: TremoloInfo = notes[i].sourceNote.TremoloInfo;
            const tremoloStrokes: number = tremoloInfo?.tremoloStrokes;
            const isTremoloBetweenNotes: boolean = tremoloInfo?.tremoloBetweenNotesStart || tremoloInfo?.tremoloBetweenNotesStop;
            if (tremoloStrokes > 0 && !isTremoloBetweenNotes) {
                const tremolo: VF.Tremolo = new VF.Tremolo(tremoloStrokes);
                (tremolo as any).extra_stroke_scale = rules.TremoloStrokeScale;
                (tremolo as any).y_spacing_scale = rules.TremoloYSpacingScale;
                vfnote.addModifier(i, tremolo);
            }
        }

        // tremolo between two notes: lengthen the stem if necessary to make room for the strokes (e.g. for 4+ strokes),
        //   as recommended by Gould (Behind Bars). The strokes are drawn in VexFlowMusicSheetDrawer.drawTremolosBetweenNotes().
        let tremoloBetweenNotes: TremoloBetweenNotes;
        for (const note of notes) {
            if (note.sourceNote.TremoloInfo?.tremoloBetweenNotes) {
                tremoloBetweenNotes = note.sourceNote.TremoloInfo.tremoloBetweenNotes;
                break;
            }
        }
        if (tremoloBetweenNotes?.strokes > 0 && !gve.parentVoiceEntry.IsGrace && vfnote.hasStem()) {
            const strokesHeight: number = tremoloBetweenNotes.strokes * rules.TremoloBetweenNotesStrokeThickness +
                (tremoloBetweenNotes.strokes - 1) * rules.TremoloBetweenNotesStrokeGap;
            // strokes + padding towards notehead and stem tip + half notehead height (the strokes region starts at the notehead's edge):
            const wantedStemLengthPx: number = (strokesHeight + 2 * rules.TremoloBetweenNotesYPadding + 0.5) * unitInPixels * staffScale;
            if (wantedStemLengthPx > (VF.Stem as any).HEIGHT * staffScale) { // default stem length (35px = 3.5 units)
                (vfnote as any).setStemLength(wantedStemLengthPx); // sets vfnote.stemExtensionOverride
                vfnote.getStem()?.setExtension(vfnote.getStemExtension()); // apply to the already built stem
            }
        }

        // half note tremolo: set notehead to half note (Vexflow otherwise takes the notehead from duration) (Hack)
        if (firstNote.Length.RealValue === 0.25 && firstNote.Notehead && firstNote.Notehead.Filled === false) {
            const keyProps: object[] = vfnote.getKeyProps();
            for (let i: number = 0; i < keyProps.length; i++) {
                (<any>keyProps[i]).code = "v81";
            }
        }
        // too early for this to be set, unless we read the custom notehead from XML, so this might be useful in future:
        //   (currently, custom notehead is set in VexFlowVoiceEntry.applyCustomNoteheads(), which happens after load(), unlike this)
        // for (let i: number = 0; i < notes.length; i++) {
        //     const note: VexFlowGraphicalNote = notes[i] as VexFlowGraphicalNote;
        //     if (note.sourceNote.CustomNoteheadVFCode) {
        //         // (vfnote as any).customGlyphs[i] = note.CustomNoteheadVFCode;
        //         const keyProps: Object[] = vfnote.getKeyProps();
        //         (<any>keyProps[i]).code = note.sourceNote.CustomNoteheadVFCode;
        //     }
        // }

        for (let i: number = 0, len: number = numDots; i < len; ++i) {
            vfnote.addDotToAll();
        }
        return vfnote;
    }

    /** Scales the modifiers of a note on a scaled staff, which VexFlow draws in a fixed size. Call once, after all are added. */
    public static scaleNoteModifiers(vfnote: VF.StemmableNote, scale: number): void {
        if (scale === 1 || !vfnote || (vfnote as any).osmdModifiersScaled) {
            return;
        }
        (vfnote as any).osmdModifiersScaled = true;
        for (const modifier of (vfnote as any).modifiers ?? []) {
            if (modifier instanceof VF.Accidental) {
                (modifier as any).render_options.font_scale *= scale;
                (modifier as any).render_options.parenLeftPadding *= scale;
                (modifier as any).render_options.parenRightPadding *= scale;
                (modifier as any).reset();
            } else if (modifier instanceof VF.Dot) {
                (modifier as any).radius *= scale;
                modifier.setWidth(modifier.getWidth() * scale);
            } else if (modifier instanceof VF.Articulation) {
                const articulation: any = modifier;
                articulation.render_options.font_scale *= scale;
                articulation.glyph = new VF.Glyph(articulation.articulation.code, articulation.render_options.font_scale);
                articulation.setWidth(articulation.glyph.getMetrics().width);
            } else if (modifier instanceof VF.Ornament) {
                const ornament: any = modifier;
                ornament.render_options.font_scale *= scale;
                ornament.glyph = new VF.Glyph(ornament.ornament.code, ornament.render_options.font_scale);
                ornament.glyph.setOrigin(0.5, 1.0);
                // keep the width at 0, VexFlow never sets it. The glyph's width would change the layout.
                ornament.render_options.accidentalSpacing *= scale;
                ornament.render_options.accidentalUpperPadding *= scale;
                ornament.render_options.accidentalLowerPadding *= scale;
                if (ornament.accidentalUpperCode) {
                    ornament.setUpperAccidental(ornament.accidentalUpperCode);
                }
                if (ornament.accidentalLowerCode) {
                    ornament.setLowerAccidental(ornament.accidentalLowerCode);
                }
            } else {
                // texts and glyphs of the other modifiers: fingerings, string numbers, annotations, strokes, tremolos
                const other: any = modifier;
                if (other.font?.size) {
                    other.font = { ...other.font, size: other.font.size * scale };
                }
                if (other.render_options?.font_scale) {
                    other.render_options.font_scale *= scale;
                }
                if (typeof other.radius === "number") {
                    other.radius *= scale; // string number circles
                }
                if (other.getWidth?.() > 0 && !(other instanceof VF.GraceNoteGroup) && !(other instanceof VF.NoteSubGroup)) {
                    other.setWidth(other.getWidth() * scale);
                }
            }
        }
    }

    public static generateArticulations(vfnote: VF.StemmableNote, gNote: GraphicalNote,
                                        rules: EngravingRules): void {
        if (!vfnote || vfnote.getAttribute("type") === "GhostNote") {
            return;
        }

        // While another voice sounds in the staff, a mark at the note head faces it, e.g. the accent above a stem-down A4
        //   lands on the head of a stem-up C5 of the other voice. Two parts sharing a staff put their marks at the stem end
        //   instead (Gould, Behind Bars, pp. 117-118). A beamed group is placed as a whole, at the stem end if another voice
        //   sounds during any of its notes: not some dots below the heads and some above the beam. A placement from the XML
        //   still wins.
        //   Of a chord, only the first note in the XML is in the beam (not necessarily gNote, the lowest).
        const articulations: Articulation[] = VexFlowConverter.getDrawnArticulations(gNote.sourceNote.ParentVoiceEntry);
        const beamNotes: Note[] = gNote.sourceNote.ParentVoiceEntry.Notes[0].NoteBeam?.Notes ?? [gNote.sourceNote];
        const otherVoiceSounding: boolean = articulations.length > 0 &&
            beamNotes.some((note: Note) => VexFlowConverter.otherVoiceSoundsDuring(note.ParentVoiceEntry));
        for (const articulation of articulations) {
            let vfArtPosition: number = VF.Modifier.Position.ABOVE;

            if (otherVoiceSounding) {
                if (vfnote.getStemDirection() === VF.Stem.DOWN) {
                    vfArtPosition = VF.Modifier.Position.BELOW;
                }
            } else if (vfnote.getStemDirection() === VF.Stem.UP) {
                vfArtPosition = VF.Modifier.Position.BELOW;

                // if rules.ArticulationAboveNoteForStemUp set:
                // set accents (>/^) and other articulations above note instead of below (if conditions met).
                //   Applies to accents (>/^), staccato (.), pizzicato (+), mainly (in our samples).
                //   Note that this can look bad for some piano score in the left hand,
                //   which we try to check below, though some xmls make it hard to detect the left hand
                //   by using one piano instrument per staffline instead of uniting both hands in one instrument. (e.g. An die Musik)
                if (rules.ArticulationAboveNoteForStemUp) {
                    const parentMeasure: GraphicalMeasure = gNote.parentVoiceEntry.parentStaffEntry.parentMeasure;
                    const parentStaff: Staff = parentMeasure?.ParentStaff;
                    const staves: Staff[] = parentStaff?.ParentInstrument.Staves;
                    // if not piano left hand / last staffline of system:
                    if (staves.length === 1 ||
                        staves.length === 2 && parentStaff !== staves[1]) {
                            // don't do this for piano left hand. See Schubert An die Musik left hand: looks bad with accents below
                            vfArtPosition = VF.Modifier.Position.ABOVE;
                    }
                    // this "piano left hand check" could be extended to also match old scores using 1 instrument per hand,
                    //   but this can get complicated especially if there's also e.g. a voice instrument above. (e.g. Schubert An die Musik)
                }
            }
            let vfArt: VF.Articulation = undefined;
            const articulationEnum: ArticulationEnum = articulation.articulationEnum;
            if (rules.ArticulationPlacementFromXML) {
                if (articulation.placement === PlacementEnum.Above) {
                    vfArtPosition = VF.Modifier.Position.ABOVE;
                } else if (articulation.placement === PlacementEnum.Below) {
                    vfArtPosition = VF.Modifier.Position.BELOW;
                } // else if undefined: don't change
            }
            switch (articulationEnum) {
                case ArticulationEnum.accent: {
                    vfArt = new VF.Articulation("a>");
                    (vfArt as any).render_options = {
                        ...(vfArt as any).render_options,
                        extra_left_px: 0,
                        extra_right_px: 0,
                    };
                    // Override the articulation's width calculation to prevent extra spacing
                    const originalGetWidth: any = (vfArt as any).getWidth;
                    if (originalGetWidth) {
                        (vfArt as any).getWidth = function (): number {
                        return 0; // Return 0 width to prevent articulations from adding spacing
                        // best example: Schubert - An die Musik, measure 2
                        };
                    }
                    break;
                }
                case ArticulationEnum.breathmark: {
                    vfArt = new VF.Articulation("abr");
                    if (articulation.placement === PlacementEnum.Above) {
                        vfArtPosition = VF.Modifier.Position.ABOVE;
                    }
                    (vfArt as any).breathMarkDistance = rules.BreathMarkDistance; // default 0.8 = 80% towards next note or staff end
                    break;
                }
                case ArticulationEnum.downbow: {
                    vfArt = new VF.Articulation("am");
                    if (articulation.placement === undefined) { // downbow/upbow should be above by default
                        vfArtPosition = VF.Modifier.Position.ABOVE;
                        articulation.placement = PlacementEnum.Above;
                    }
                    break;
                }
                case ArticulationEnum.fermata: {
                    vfArt = new VF.Articulation("a@a");
                    vfArtPosition = VF.Modifier.Position.ABOVE;
                    articulation.placement = PlacementEnum.Above;
                    break;
                }
                case ArticulationEnum.marcatodown: {
                    vfArt = new VF.Articulation("a|"); // Vexflow only knows marcato up, so we use a down stroke here.
                    break;
                }
                case ArticulationEnum.marcatoup: {
                    vfArt = new VF.Articulation("a^");
                    // according to Gould - Behind Bars, Marcato should always be above the staff, regardless of stem direction.
                    vfArtPosition = VF.Modifier.Position.ABOVE;
                    // alternative: place close to note (below staff if below 3rd line). looks strange though, see test_marcato_position
                    // if (rules.PositionMarcatoCloseToNote) {
                    //     const noteLine: number = vfnote.getLineNumber();
                    //     if (noteLine > 3) {
                    //         vfArtPosition = VF.Modifier.Position.ABOVE;
                    //     } else {
                    //         vfArtPosition = VF.Modifier.Position.BELOW;
                    //     }
                    //     //console.log("measure " + gNote.parentVoiceEntry.parentStaffEntry.parentMeasure.MeasureNumber + ", line " + noteLine);
                    // }
                    break;
                }
                case ArticulationEnum.invertedfermata: {
                    // drawn at the last voice entry of the staff entry, see getDrawnArticulations()
                    vfArt = new VF.Articulation("a@u");
                    vfArtPosition = VF.Modifier.Position.BELOW;
                    articulation.placement = PlacementEnum.Below;
                    break;
                }
                case ArticulationEnum.lefthandpizzicato: {
                    vfArt = new VF.Articulation("a+");
                    break;
                }
                case ArticulationEnum.naturalharmonic: {
                    vfArt = new VF.Articulation("ah");
                    break;
                }
                case ArticulationEnum.snappizzicato: {
                    vfArt = new VF.Articulation("ao");
                    break;
                }
                case ArticulationEnum.staccatissimo: {
                    vfArt = new VF.Articulation("av");
                    break;
                }
                case ArticulationEnum.staccato: {
                    vfArt = new VF.Articulation("a.");
                    break;
                }
                case ArticulationEnum.tenuto: {
                    vfArt = new VF.Articulation("a-");
                    break;
                }
                case ArticulationEnum.upbow: {
                    vfArt = new VF.Articulation("a|");
                    if (articulation.placement === undefined) { // downbow/upbow should be above by default
                        vfArtPosition = VF.Modifier.Position.ABOVE;
                        articulation.placement = PlacementEnum.Above;
                    }
                    break;
                }
                case ArticulationEnum.strongaccent: {
                    vfArt = new VF.Articulation("a^");
                    break;
                }
                default: {
                    break;
                }
            }
            if (vfArt) {
                vfArt.setPosition(vfArtPosition);
                (vfnote as StaveNote).addModifier(0, vfArt);
            }
        }
    }

    /** The articulations drawn at the voice entry's note: its own, but the inverted fermatas of its staff entry go to the
     *  staff entry's last voice entry, so that they don't overlap the notes of the other voices (#1278): the fermata of a
     *  stem-up note is drawn right below a lower voice's note, not over it.
     *  The model stays as it is. Before, the fermata was added to the last voice entry's articulations (and stayed in its
     *  own voice entry's), so every further calculation, e.g. after updateGraphic(), drew it once more. */
    private static getDrawnArticulations(voiceEntry: VoiceEntry): Articulation[] {
        const isInvertedFermata: (articulation: Articulation) => boolean =
            (articulation: Articulation): boolean => articulation.articulationEnum === ArticulationEnum.invertedfermata;
        const staffVoiceEntries: VoiceEntry[] = voiceEntry.ParentSourceStaffEntry?.VoiceEntries ?? [voiceEntry];
        if (voiceEntry !== CollectionUtil.getLastElement(staffVoiceEntries)) {
            return voiceEntry.Articulations.filter((articulation: Articulation): boolean => !isInvertedFermata(articulation));
        }
        const articulations: Articulation[] = voiceEntry.Articulations.slice();
        for (const otherVoiceEntry of staffVoiceEntries) {
            if (otherVoiceEntry !== voiceEntry) {
                articulations.push(...otherVoiceEntry.Articulations.filter(isInvertedFermata));
            }
        }
        return articulations;
    }

    /** Whether a visible note or rest of another voice in the staff sounds during the voice entry, e.g. a half note of
     *  another voice under the second quarter of the measure. Notes and rests that aren't drawn (see Note.isVisible()),
     *  e.g. of a voice only for playback, don't count. */
    private static otherVoiceSoundsDuring(voiceEntry: VoiceEntry): boolean {
        const length: (entry: VoiceEntry) => number =
            (entry: VoiceEntry): number => Math.max(...entry.Notes.map((note: Note) => note.Length.RealValue));
        const staffEntry: SourceStaffEntry = voiceEntry.ParentSourceStaffEntry;
        const staffIndex: number = staffEntry.ParentStaff.idInMusicSheet;
        const start: number = staffEntry.Timestamp.RealValue;
        const end: number = start + length(voiceEntry);
        for (const container of staffEntry.VerticalContainerParent.ParentMeasure.VerticalSourceStaffEntryContainers) {
            const otherStaffEntry: SourceStaffEntry = container.StaffEntries[staffIndex];
            const otherStart: number = otherStaffEntry?.Timestamp.RealValue;
            if (!otherStaffEntry || otherStart >= end) {
                continue;
            }
            for (const other of otherStaffEntry.VoiceEntries) {
                if (other.ParentVoice !== voiceEntry.ParentVoice && otherStart + length(other) > start &&
                    other.Notes.some((note: Note) => note.isVisible())) {
                    return true;
                }
            }
        }
        return false;
    }

    public static generateOrnaments(vfnote: VF.StemmableNote, oContainer: OrnamentContainer): void {
        let vfPosition: number = VF.Modifier.Position.ABOVE;
        if (oContainer.placement === PlacementEnum.Below) {
            vfPosition = VF.Modifier.Position.BELOW;
        }

        let vfOrna: VF.Ornament = undefined;
        switch (oContainer.GetOrnament) {
            case OrnamentEnum.DelayedInvertedTurn: {
                vfOrna = new VF.Ornament("turn_inverted");
                vfOrna.setDelayed(true);
                break;
            }
            case OrnamentEnum.DelayedTurn: {
                vfOrna = new VF.Ornament("turn");
                vfOrna.setDelayed(true);
                break;
            }
            case OrnamentEnum.InvertedMordent: {
                vfOrna = new VF.Ornament("mordent"); // Vexflow uses baroque, not MusicXML definition
                vfOrna.setDelayed(false);
                break;
            }
            case OrnamentEnum.InvertedTurn: {
                vfOrna = new VF.Ornament("turn_inverted");
                vfOrna.setDelayed(false);
                break;
            }
            case OrnamentEnum.Mordent: {
                vfOrna = new VF.Ornament("mordent_inverted");
                vfOrna.setDelayed(false);
                break;
            }
            case OrnamentEnum.Trill: {
                vfOrna = new VF.Ornament("tr");
                vfOrna.setDelayed(false);
                break;
            }
            case OrnamentEnum.Turn: {
                vfOrna = new VF.Ornament("turn");
                vfOrna.setDelayed(false);
                break;
            }
            default: {
                log.warn("unhandled OrnamentEnum type: " + oContainer.GetOrnament);
                return;
            }
        }
        if (vfOrna) {
            // a list of accidentals, which our VexFlowPatch of ornament.js draws side by side
            if (oContainer.AccidentalBelow !== AccidentalEnum.NONE) {
                vfOrna.setLowerAccidental(
                    VexFlowConverter.ornamentAccidentals(oContainer.AccidentalBelow, oContainer.AccidentalBelowXml) as any);
            }
            if (oContainer.AccidentalAbove !== AccidentalEnum.NONE) {
                vfOrna.setUpperAccidental(
                    VexFlowConverter.ornamentAccidentals(oContainer.AccidentalAbove, oContainer.AccidentalAboveXml) as any);
            }
            vfOrna.setPosition(vfPosition);
            (vfnote as StaveNote).addModifier(0, vfOrna);
        }
    }

    /** The VexFlow accidentals of an ornament's accidental mark, from left to right. As for notes in StaveNote(),
     *  marks without a glyph of their own are drawn as two accidentals, e.g. sharp-sharp as two sharps. */
    public static ornamentAccidentals(accidental: AccidentalEnum, accidentalXml: string): string[] {
        switch (accidental) {
            case AccidentalEnum.DOUBLESHARP:
                return accidentalXml === "sharp-sharp" ? ["#", "#"] : ["##"];
            case AccidentalEnum.SHARP:
                return accidentalXml === "natural-sharp" ? ["n", "#"] : ["#"];
            case AccidentalEnum.FLAT:
                return accidentalXml === "natural-flat" ? ["n", "b"] : ["b"];
            case AccidentalEnum.TRIPLESHARP:
                return ["#", "##"];
            case AccidentalEnum.TRIPLEFLAT:
                return ["b", "bb"];
            default:
                return [Pitch.accidentalVexflow(accidental)];
        }
    }

    public static StrokeTypeFromArpeggioType(arpeggioType: ArpeggioType): VF.Stroke.Type {
        switch (arpeggioType) {
            case ArpeggioType.ARPEGGIO_DIRECTIONLESS:
                return VF.Stroke.Type.ARPEGGIO_DIRECTIONLESS;
            case ArpeggioType.BRUSH_DOWN:
                return VF.Stroke.Type.BRUSH_UP; // TODO somehow up and down are mixed up in Vexflow right now
            case ArpeggioType.BRUSH_UP:
                return VF.Stroke.Type.BRUSH_DOWN; // TODO somehow up and down are mixed up in Vexflow right now
            case ArpeggioType.RASQUEDO_DOWN:
                return VF.Stroke.Type.RASQUEDO_UP;
            case ArpeggioType.RASQUEDO_UP:
                return VF.Stroke.Type.RASQUEDO_DOWN;
            case ArpeggioType.ROLL_DOWN:
                return VF.Stroke.Type.ROLL_UP; // TODO somehow up and down are mixed up in Vexflow right now
            case ArpeggioType.ROLL_UP:
                return VF.Stroke.Type.ROLL_DOWN; // TODO somehow up and down are mixed up in Vexflow right now
            default:
                return VF.Stroke.Type.ARPEGGIO_DIRECTIONLESS;
        }
    }

    /**
     * Convert a set of GraphicalNotes to a VexFlow StaveNote
     * @param notes form a chord on the staff
     * @returns {VF.StaveNote}
     */
    public static CreateTabNote(gve: GraphicalVoiceEntry): VF.TabNote {
        const tabPositions: {str: number, fret: number}[] = [];
        const notes: GraphicalNote[] = gve.notes.reverse();
        const tabBends: { type: number, text: string }[][] = [];
        const frac: Fraction = gve.notes[0].graphicalNoteLength;
        const isTuplet: boolean = gve.notes[0].sourceNote.NoteTuplet !== undefined;
        let duration: string = VexFlowConverter.durations(frac, isTuplet)[0];
        let numDots: number = 0;
        const rules: EngravingRules = gve.parentStaffEntry.parentMeasure.parentSourceMeasure.Rules;
        let isXNotehead: boolean = false;
        for (const note of gve.notes) {
            const tabNote: TabNote = note.sourceNote as TabNote;
            const tabPhrases: { type: number, text: string }[] = [];
            tabBends.push(tabPhrases);
            let tabPosition: {str: number, fret: number} = {str: tabNote.DisplayedStringNumberTab, fret: tabNote.DisplayedFretNumber};
            if (!(note.sourceNote instanceof TabNote)) {
                log.info(`invalid tab note: ${note.sourceNote.Pitch.ToString()} in measure ${gve.parentStaffEntry.parentMeasure.MeasureNumber}` +
                    ", likely missing XML string+fret number.");
                tabPosition = {str: 1, fret: 0}; // random safe values, otherwise it's both undefined for invalid notes
            }
            if (rules.TabUseXNoteheadShapeForTabNote && note.sourceNote.Notehead?.Shape === NoteHeadShape.X) {
                (tabPosition as any).fret = "x";
                isXNotehead = true;
            }
            if (tabNote.FretVisible === false) {
                (tabPosition as any).fret = "";
            } else if (tabNote.FretParentheses) {
                (tabPosition as any).fret = `(${tabPosition.fret})`;
            }
            tabPositions.push(tabPosition);
            if (tabNote.BendArray && tabNote.isVisible()) {
                // Like Guitar Pro and MuseScore, a bend is labeled with how far the string is bent after it, from the unbent note:
                //   a half step and another half step are "1/2" and "Full", a release that leaves a half step is "1/2".
                let bentSemitones: number = 0;
                tabNote.BendArray.forEach( function( bend: {bendalter: number, direction: string} ): void {
                    if (bend.bendalter === 0) { return; }
                    if (bend.direction === "up") {
                        bentSemitones += Math.abs(bend.bendalter);
                        tabPhrases.push({type: VF.Bend.UP, text: VexFlowConverter.bendText(bentSemitones)});
                    } else {
                        bentSemitones -= Math.abs(bend.bendalter);
                        // a release back to the unbent note isn't labeled
                        tabPhrases.push({type: VF.Bend.DOWN, text: bentSemitones > 0 ? VexFlowConverter.bendText(bentSemitones) : ""});
                    }
                });
            }

            if (numDots < note.numberOfDots) {
                numDots = note.numberOfDots;
            }
        }
        for (let i: number = 0, len: number = numDots; i < len; ++i) {
            duration += "d";
        }

        const tabNoteStruct: { duration: string, positions: {str: number, fret: number}[] } = {
            duration: duration,
            positions: tabPositions,
        };
        const stemDirection: StemDirectionType = gve.parentVoiceEntry.WantedStemDirection;
        // MuseScore's stemless TAB and whole notes have no rhythm dots. Keep OSMD's default unchanged.
        // Hidden playback notes must not acquire a visible flag or dot; RenderHiddenNotes can opt them back in.
        const renderRhythm: boolean = rules.TabRhythmRendered && !gve.parentVoiceEntry.IsGrace &&
            notes.some(note => note.sourceNote.isVisible()) &&
            gve.parentVoiceEntry.StemDirectionXml !== StemDirectionType.None && stemDirection !== StemDirectionType.None &&
            (gve.notes[0].sourceNote.TypeLength ?? frac).RealValue < 1;
        let vfnote: VF.TabNote;
        if (gve.parentVoiceEntry?.IsGrace) {
            // Grace note in a tab staff: Vexflow's GraceTabNote draws the fret number smaller (scale 0.6, 7.5pt instead of 10pt font).
            //   It is drawn as part of a GraceNoteGroup attached to its main note, see VexFlowTabMeasure.graphicalMeasureCreatedCalculations() (#1721)
            vfnote = new (VF as any).GraceTabNote(tabNoteStruct); // GraceTabNote is missing in the vexflow typings
        } else {
            vfnote = renderRhythm ? new VF.TabNote(tabNoteStruct, true) : new VF.TabNote(tabNoteStruct);
            if (renderRhythm) {
                if (gve.notes[0].sourceNote.TypeLength?.RealValue === 0.5) {
                    // Like MuseScore, distinguish half notes from quarters with a half-length TAB rhythm stem.
                    (vfnote as any).setStemLength(vfnote.getStemLength() / 2); // the VexFlow typings omit the argument
                }
                vfnote.setStemDirection(stemDirection === StemDirectionType.Down ? VF.Stem.DOWN : VF.Stem.UP);
                gve.parentVoiceEntry.StemDirection = stemDirection === StemDirectionType.Down ? StemDirectionType.Down : StemDirectionType.Up;
            }
        }
        (vfnote as any).render_options.font = VexFlowConverter.vexFlowTextCssFont((vfnote as any).render_options.font, rules);
        const requestedWeight: string = rules.TabFretFontWeight?.trim().toLowerCase() || "normal";
        const fretWeight: string = requestedWeight === "400" ? "normal" : requestedWeight;
        (vfnote as any).render_options.font_weight = fretWeight;
        if (fretWeight !== "normal" && rules.TextMeasurer.computeTextWidthInCssFont) {
            // updateWidth() also runs before system building, before a stave has a rendering context.
            const fretFont: string = `${fretWeight} ${(vfnote as any).render_options.font}`;
            (vfnote as any).render_options.measure_fret_text = (text: string): number =>
                rules.TextMeasurer.computeTextWidthInCssFont(text, fretFont);
            vfnote.updateWidth();
        }
        if (isXNotehead) {
            // (vfnote as any).render_options.fretScale = rules.TabXNoteheadScale; // doesn't work, is overwritten later
            (vfnote as any).render_options.scale = rules.TabXNoteheadScale; // VexFlowPatch
            (vfnote as any).render_options.TabUseXNoteheadAlternativeGlyph = rules.TabUseXNoteheadAlternativeGlyph; // VexFlowPatch
            vfnote.updateWidth(); // use .scale, update glyph
        }
        if (rules.UsePageBackgroundColorForTabNotes) {
            (vfnote as any).BackgroundColor = rules.PageBackgroundColor; // may be undefined
        }
        // this fixes background color for rects around tab numbers if PageBackgroundColor set or transparent color unsupported.

        for (let i: number = 0, len: number = notes.length; i < len; i += 1) {
            (notes[i] as VexFlowGraphicalNote).setIndex(vfnote, i);
        }

        // VexFlow's Bend.format() moves each bend further right than the preceding bend of the same note.
        // Add the top string's bend first so that the curves stay nested instead of crossing.
        const bendIndices: number[] = tabBends.map((_, index) => index).sort((a, b) => tabPositions[a].str - tabPositions[b].str);
        for (const index of bendIndices) {
            const tabPhrases: {type: number, text: string}[] = tabBends[index];
            if (tabPhrases.length === 0) {
                continue;
            }
            // One Bend for all segments, so that a release continues from the preceding bend
            //   (the legacy constructor's release flag adds an up segment of its own).
            //   Without a width, VexFlow sizes each segment by its text (Bend.updateWidth()) like the legacy constructor;
            //   the typings require one.
            const bend: VF.Bend = new VF.Bend("", false, tabPhrases as { type: number, text: string, width: number }[]);
            VexFlowConverter.setVexFlowTextFontOfBend(bend, rules);
            vfnote.addModifier(bend, index);
        }

        // The duration already contains the dots in its ticks. Add only the glyphs, once per chord.
        if (renderRhythm) {
            for (let index: number = 0; index < numDots; index++) {
                vfnote.addModifier(new TabRhythmDot(), 0);
            }
        }

        return vfnote;
    }

    /**
     * Convert a ClefInstruction to a string represention of a clef type in VexFlow.
     *
     * @param clef The OSMD object to be converted representing the clef
     * @param size The VexFlow size to be used. Can be `default` or `small`.
     * As soon as #118 is done, this parameter will be dispensable.
     * @returns    A string representation of a VexFlow clef
     * @see        https://github.com/0xfe/vexflow/blob/master/src/clef.js
     * @see        https://github.com/0xfe/vexflow/blob/master/tests/clef_tests.js
     */
    public static Clef(clef: ClefInstruction, size: string = "default"): { type: string, size: string, annotation: string } {
        let type: string;
        let annotation: string;

        // Make sure size is either "default" or "small"
        if (size !== "default" && size !== "small") {
            log.warn(`Invalid VexFlow clef size "${size}" specified. Using "default".`);
            size = "default";
        }

        /*
         * For all of the following conversions, OSMD uses line numbers 1-5 starting from
         * the bottom, while VexFlow uses 0-4 starting from the top.
         */
        switch (clef.ClefType) {

            // G Clef
            case ClefEnum.G:
                switch (clef.Line) {
                    case 1:
                        type = "french"; // VexFlow line 4
                        break;
                    case 2:
                        type = "treble"; // VexFlow line 3
                        break;
                    default:
                        type = "treble";
                        log.error(`Clef ${ClefEnum[clef.ClefType]} on line ${clef.Line} not supported by VexFlow. Using default value "${type}".`);
                }
                break;

            // F Clef
            case ClefEnum.F:
                switch (clef.Line) {
                  case 4:
                      type = "bass"; // VexFlow line 1
                      break;
                  case 3:
                      type = "baritone-f"; // VexFlow line 2
                      break;
                  case 5:
                      type = "subbass"; // VexFlow line 0
                      break;
                  default:
                      type = "bass";
                      log.error(`Clef ${ClefEnum[clef.ClefType]} on line ${clef.Line} not supported by VexFlow. Using default value "${type}".`);
                }
                break;

            // C Clef
            case ClefEnum.C:
                switch (clef.Line) {
                  case 3:
                      type = "alto"; // VexFlow line 2
                      break;
                  case 4:
                      type = "tenor"; // VexFlow line 1
                      break;
                  case 1:
                      type = "soprano"; // VexFlow line 4
                      break;
                  case 2:
                      type = "mezzo-soprano"; // VexFlow line 3
                      break;
                  default:
                      type = "alto";
                      log.error(`Clef ${ClefEnum[clef.ClefType]} on line ${clef.Line} not supported by VexFlow. Using default value "${type}".`);
                }
                break;

            // Percussion Clef
            case ClefEnum.percussion:
                type = "percussion";
                break;

            // TAB Clef
            case ClefEnum.TAB:
                // only used currently for creating the notes in the normal stave: There we need a normal treble clef
                type = "treble";
                break;
            default:
                log.info("bad clef type: " + clef.ClefType);
                type = "treble";
        }

        // annotations in vexflow don't allow bass and 8va. No matter the offset :(
        if (clef.OctaveOffset === 1 && type !== "bass" ) {
            annotation = "8va";
        } else if (clef.OctaveOffset === -1) {
            annotation = "8vb";
        }
        return { type, size, annotation };
    }

    /**
     * Convert a RhythmInstruction to a VexFlow TimeSignature object
     * @param rhythm
     * @returns {VF.TimeSignature}
     * @constructor
     */
    public static TimeSignature(rhythm: RhythmInstruction): VF.TimeSignature {
        let timeSpec: string;
        switch (rhythm.SymbolEnum) {
            case RhythmSymbolEnum.NONE:
                timeSpec = (rhythm.NumeratorGroups?.join("+") ?? rhythm.Rhythm.Numerator) + "/" + rhythm.Rhythm.Denominator;
                break;
            case RhythmSymbolEnum.COMMON:
                timeSpec = "C";
                break;
            case RhythmSymbolEnum.CUT:
                timeSpec = "C|";
                break;
            default:
        }
        return new VF.TimeSignature(timeSpec);
    }

    /**
     * Convert a KeyInstruction to a string representing in VexFlow a key
     * @param key
     * @returns {string}
     */
    public static keySignature(key: KeyInstruction): string {
        if (!key) {
            return undefined;
        }
        let ret: string;
        switch (key.Mode) {
            case KeyEnum.minor:
                ret = VexFlowConverter.minorMap[key.Key] + "m";
                break;
            case KeyEnum.major:
                ret = VexFlowConverter.majorMap[key.Key];
                break;
            // some XMLs don't have the mode set despite having a key signature.
            case KeyEnum.none:
                ret = VexFlowConverter.majorMap[key.Key];
                break;
            default:
                ret = "C";
        }
        return ret;
    }

    /**
     * Converts a lineType to a VexFlow StaveConnector type
     * @param lineType
     * @returns {any}
     */
    public static line(lineType: SystemLinesEnum, linePosition: SystemLinePosition): any {
        switch (lineType) {
            case SystemLinesEnum.SingleThin:
                if (linePosition === SystemLinePosition.MeasureBegin) {
                    return VF.StaveConnector.type.SINGLE;
                }
                return VF.StaveConnector.type.SINGLE_RIGHT;
            case SystemLinesEnum.DoubleThin:
                return VF.StaveConnector.type.THIN_DOUBLE;
            case SystemLinesEnum.ThinBold:
                return VF.StaveConnector.type.BOLD_DOUBLE_RIGHT;
            case SystemLinesEnum.BoldThinDots:
                return VF.StaveConnector.type.BOLD_DOUBLE_LEFT;
            case SystemLinesEnum.DotsThinBold:
                return VF.StaveConnector.type.BOLD_DOUBLE_RIGHT;
            case SystemLinesEnum.DotsBoldBoldDots:
                return VF.StaveConnector.type.BOLD_DOUBLE_RIGHT;
            case SystemLinesEnum.None:
                return VF.StaveConnector.type.NONE;
            case SystemLinesEnum.DoubleBold:
                // two heavy lines at the right of the staves, over their Barline.type.DOUBLE_HEAVY end barlines (VexFlowPatch).
                //   Without a type, the connector kept VexFlow's default DOUBLE, a heavy line left of the measure's start.
                return (VF.StaveConnector.type as any).DOUBLE_HEAVY_RIGHT;
            default:
                // the other styles (dashed, heavy, dotted, ...) are drawn as a regular barline in the staves
                //   (see VexFlowMeasure.addMeasureLine()). Without a type, the connector kept VexFlow's default DOUBLE.
                return VexFlowConverter.line(SystemLinesEnum.SingleThin, linePosition);
        }
    }

    /**
     * Construct a string which can be used in a CSS font property
     * @param fontSize
     * @param fontStyle
     * @param font
     * @returns {string}
     */
    public static font(fontSize: number, fontStyle: FontStyles = FontStyles.Regular,
                       font: Fonts = Fonts.TimesNewRoman, rules: EngravingRules, fontFamily: string = undefined): string {
        let style: string = "normal";
        let weight: string = "normal";
        let family: string = `'${rules.DefaultFontFamily}'`; // default "'Times New Roman'"

        switch (fontStyle) {
            case FontStyles.Bold:
                weight = "bold";
                break;
            case FontStyles.Italic:
                style = "italic";
                break;
            case FontStyles.BoldItalic:
                style = "italic";
                weight = "bold";
                break;
            case FontStyles.Underlined:
                // TODO
                break;
            default:
                break;
        }

        switch (font) { // currently not used
            case Fonts.Kokila:
                // TODO Not Supported
                break;
            default:
        }

        if (fontFamily && fontFamily !== "default") {
            family = `'${fontFamily}'`;
        }

        return style + " " + weight + " " + Math.floor(fontSize) + "px " + family;
    }

    /**
     * Sets EngravingRules.VexFlowTextFontFamily, if given, as the family of a font that VexFlow draws a text in,
     * e.g. a rehearsal mark's. The size, weight and style stay VexFlow's.
     */
    public static setVexFlowTextFontFamily(font: { family: string }, rules: EngravingRules): void {
        if (rules.VexFlowTextFontFamily) {
            font.family = rules.VexFlowTextFontFamily;
        }
    }

    /**
     * Returns the text of a tab bend that leaves the string bent by the given semitones from the unbent note (the note's bends
     * so far minus its releases, independent of the fret), in whole tones like in tablature:
     * "1/4", "1/2", "3/4", "Full" (a whole tone), "1 1/4", "1 1/2", ..., "2". Rounded to quarter tones.
     */
    private static bendText(semitones: number): string {
        const quarterTones: number = Math.round(Math.abs(semitones) * 2);
        if (quarterTones === 4) {
            return "Full";
        }
        const wholeTones: number = Math.floor(quarterTones / 4);
        const fraction: string = ["", "1/4", "1/2", "3/4"][quarterTones % 4];
        return wholeTones > 0 ? `${wholeTones} ${fraction}`.trim() : fraction;
    }

    /**
     * Draws the text of a bend in EngravingRules.VexFlowTextFontFamily, if given.
     * VexFlow sizes a bend by an estimate of its text width (7px per character, which fits its 10pt Arial),
     * so the bend is widened where its text is wider in that family, as VexFlow's Bend.updateWidth() would size it,
     * if the TextMeasurer can measure it (see ITextMeasurer.computeTextWidthInCssFont()).
     */
    private static setVexFlowTextFontOfBend(bend: VF.Bend, rules: EngravingRules): void {
        if (!rules.VexFlowTextFontFamily) {
            return;
        }
        const font: string = VexFlowConverter.vexFlowTextCssFont((bend as any).font, rules);
        (bend as any).setFont(font);
        if (!rules.TextMeasurer.computeTextWidthInCssFont) {
            return;
        }
        for (const part of (bend as any).phrase) {
            const textWidth: number = rules.TextMeasurer.computeTextWidthInCssFont(part.text, font);
            part.width = Math.max(part.width, textWidth + 3);
            part.draw_width = part.width / 2;
        }
        (bend as any).updateWidth();
    }

    /** Like setVexFlowTextFontFamily(), for the CSS fonts like "10pt Arial" that VexFlow uses for tab fret numbers and bends. */
    public static vexFlowTextCssFont(cssFont: string, rules: EngravingRules): string {
        if (!rules.VexFlowTextFontFamily) {
            return cssFont;
        }
        return `${cssFont.split(" ")[0]} ${rules.VexFlowTextFontFamily}`;
    }

    /**
     * Converts the style into a string that VexFlow RenderContext can understand
     * as the weight of the font
     */
    public static fontStyle(style: FontStyles): string {
        switch (style) {
            case FontStyles.Bold:
                return "bold";
            case FontStyles.Italic:
                return "italic";
            case FontStyles.BoldItalic:
                return "italic bold";
            default:
                return "normal";
        }
    }

    /**
     * Convert OutlineAndFillStyle to CSS properties
     * @param styleId
     * @returns {string}
     */
    public static style(styleId: OutlineAndFillStyleEnum): string {
        const ret: string = OUTLINE_AND_FILL_STYLE_DICT.getValue(styleId);
        return ret;
    }
}
