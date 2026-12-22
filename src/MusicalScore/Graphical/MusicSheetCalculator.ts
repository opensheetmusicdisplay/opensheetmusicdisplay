import { GraphicalStaffEntry } from "./GraphicalStaffEntry";
import { StaffLine } from "./StaffLine";
import { GraphicalMusicSheet } from "./GraphicalMusicSheet";
import { EngravingRules } from "./EngravingRules";
import { Tie } from "../VoiceData/Tie";
import { Fraction } from "../../Common/DataObjects/Fraction";
import { Note } from "../VoiceData/Note";
import { MusicSheet } from "../MusicSheet";
import { GraphicalMeasure } from "./GraphicalMeasure";
import {ClefInstruction, ClefEnum} from "../VoiceData/Instructions/ClefInstruction";
import { LyricWord } from "../VoiceData/Lyrics/LyricsWord";
import { SourceMeasure } from "../VoiceData/SourceMeasure";
import { GraphicalMusicPage } from "./GraphicalMusicPage";
import { GraphicalNote } from "./GraphicalNote";
import { Beam } from "../VoiceData/Beam";
import { OctaveEnum } from "../VoiceData/Expressions/ContinuousExpressions/OctaveShift";
import { VoiceEntry, StemDirectionType } from "../VoiceData/VoiceEntry";
import { OrnamentContainer } from "../VoiceData/OrnamentContainer";
import { Articulation } from "../VoiceData/Articulation";
import { Tuplet } from "../VoiceData/Tuplet";
import { MusicSystem } from "./MusicSystem";
import { GraphicalTie } from "./GraphicalTie";
import { RepetitionInstruction, RepetitionInstructionEnum, AlignmentType } from "../VoiceData/Instructions/RepetitionInstruction";
import { MultiExpression, MultiExpressionEntry } from "../VoiceData/Expressions/MultiExpression";
import { MoodExpression } from "../VoiceData/Expressions/MoodExpression";
import { UnknownExpression } from "../VoiceData/Expressions/UnknownExpression";
import { StaffEntryLink } from "../VoiceData/StaffEntryLink";
import { MusicSystemBuilder } from "./MusicSystemBuilder";
import { SystemLinesEnum } from "./SystemLinesEnum";
import { MultiTempoExpression } from "../VoiceData/Expressions/MultiTempoExpression";
import { Repetition } from "../MusicSource/Repetition";
import { PointF2D } from "../../Common/DataObjects/PointF2D";
import { SourceStaffEntry } from "../VoiceData/SourceStaffEntry";
import { BoundingBox } from "./BoundingBox";
import { Instrument } from "../Instrument";
import { GraphicalLabel } from "./GraphicalLabel";
import { TextAlignmentEnum } from "../../Common/Enums/TextAlignment";
import { VerticalGraphicalStaffEntryContainer } from "./VerticalGraphicalStaffEntryContainer";
import { KeyInstruction } from "../VoiceData/Instructions/KeyInstruction";
import { AbstractNotationInstruction } from "../VoiceData/Instructions/AbstractNotationInstruction";
import { TechnicalInstruction, TechnicalInstructionType } from "../VoiceData/Instructions/TechnicalInstruction";
import { Pitch } from "../../Common/DataObjects/Pitch";
import { LinkedVoice } from "../VoiceData/LinkedVoice";
import { ColDirEnum } from "./BoundingBox";
import { ITransposeCalculator } from "../Interfaces/ITransposeCalculator";
import { OctaveShiftParams } from "./OctaveShiftParams";
import { AccidentalCalculator } from "./AccidentalCalculator";
import { MidiInstrument } from "../VoiceData/Instructions/ClefInstruction";
import { Staff } from "../VoiceData/Staff";
import { OctaveShift } from "../VoiceData/Expressions/ContinuousExpressions/OctaveShift";
import { NoteHeadShape } from "../VoiceData/Notehead";
import { log } from "../../Common/Logging";
import { GraphicalLyricEntry } from "./GraphicalLyricEntry";
import { GraphicalLyricWord } from "./GraphicalLyricWord";
import { GraphicalLine } from "./GraphicalLine";
import { Label } from "../Label";
import { GraphicalVoiceEntry } from "./GraphicalVoiceEntry";
import { VerticalSourceStaffEntryContainer } from "../VoiceData/VerticalSourceStaffEntryContainer";
import { SkyBottomLineCalculator } from "./SkyBottomLineCalculator";
import { AbstractExpression, PlacementEnum } from "../VoiceData/Expressions/AbstractExpression";
import { AbstractGraphicalInstruction } from "./AbstractGraphicalInstruction";
import { GraphicalInstantaneousTempoExpression } from "./GraphicalInstantaneousTempoExpression";
import { InstantaneousTempoExpression, MetronomeNote, MetronomeNoteGroup } from "../VoiceData/Expressions/InstantaneousTempoExpression";
import { ContinuousTempoExpression } from "../VoiceData/Expressions/ContinuousExpressions/ContinuousTempoExpression";
import { FontStyles } from "../../Common/Enums/FontStyles";
import { AbstractTempoExpression } from "../VoiceData/Expressions/AbstractTempoExpression";
import { GraphicalInstantaneousDynamicExpression } from "./GraphicalInstantaneousDynamicExpression";
import { AbstractGraphicalExpression } from "./AbstractGraphicalExpression";
import { ContDynamicEnum, ContinuousDynamicExpression } from "../VoiceData/Expressions/ContinuousExpressions/ContinuousDynamicExpression";
import { GraphicalContinuousDynamicExpression } from "./GraphicalContinuousDynamicExpression";
import { FillEmptyMeasuresWithWholeRests } from "../../OpenSheetMusicDisplay/OSMDOptions";
import { IStafflineNoteCalculator } from "../Interfaces/IStafflineNoteCalculator";
import { GraphicalUnknownExpression } from "./GraphicalUnknownExpression";
import { GraphicalDashes } from "./GraphicalDashes";
import { Dashes } from "../VoiceData/Expressions/ContinuousExpressions/Dashes";
import { GraphicalChordSymbolContainer } from "./GraphicalChordSymbolContainer";
import { LyricsEntry } from "../VoiceData/Lyrics/LyricsEntry";
import { Voice } from "../VoiceData/Voice";
import { TabNote } from "../VoiceData/TabNote";
import { TabFretTransposer } from "./TabFretTransposer";
import { CollectionUtil } from "../../Util/CollectionUtil";

/** The lyric and chord symbol overflows (per staff and verse) that the minimum width of a vertical measure carries to the
 *  next one, see MusicSheetCalculator.saveMeasureWidthCarryState().
 *  @internal
 */
export interface IMeasureWidthCarryState {
    lyrics: Map<Staff, number[]>;
    chords: Map<Staff, number[]>;
}

/** A column's width and the overflow carried to the next column. */
interface IStaffScaleColumnLayout {
    width: number;
    outgoing: IMeasureWidthCarryState;
}

/** The minimum staff entries widths of each column when the score has staff scale variants. */
interface IStaffScaleColumnWidths {
    /** The width carry state before the column. */
    carryState: IMeasureWidthCarryState;
    /** The global and the measure's width factor. */
    widthFactor: number;
    /** The width of each combination of main measures and variants, see staffScaleColumnKey(). */
    widths: Map<string, IStaffScaleColumnLayout>;
    /** The carry state of the last chosen combination. */
    outgoing?: IMeasureWidthCarryState;
}

/**
 * Class used to do all the calculations in a MusicSheet, which in the end populates a GraphicalMusicSheet.
 */
export abstract class MusicSheetCalculator {
    /** Tracks the pitches on each percussion staff, to put them on one line if there are few of them (PercussionOneLineCutoff). */
    protected stafflineNoteCalculator: IStafflineNoteCalculator;

    protected staffEntriesWithGraphicalTies: GraphicalStaffEntry[] = [];
    protected staffEntriesWithOrnaments: GraphicalStaffEntry[] = [];
    protected staffEntriesWithChordSymbols: GraphicalStaffEntry[] = [];
    protected staffLinesWithLyricWords: StaffLine[] = [];

    protected graphicalLyricWords: GraphicalLyricWord[] = [];

    protected graphicalMusicSheet: GraphicalMusicSheet;
    protected rules: EngravingRules;
    protected musicSystems: MusicSystem[];
    /** Lazy rendering: cache of computed sky/bottom lines, keyed per staff line by its system's
     *  measure range + staff index. A growing-prefix batch re-runs the (expensive) skyline pass over the
     *  whole prefix; this lets stable interior systems reuse the lines computed in an earlier batch instead
     *  of re-measuring them. Only used when EngravingRules.LazyConsistentGraphic; cleared per lazy session. */
    protected skyBottomLineCache: Map<string, { sky: number[], bottom: number[] }> = new Map();
    /** The first and the last measure to draw (source measure indices, limited to the sheet) when the multiple rest measures were
     *  made, which begin and end with them, see prepareGraphicalMusicSheet() and multiRestsFitDrawRange(). */
    private multiRestsDrawRange: [number, number] = [0, 0];
    /** Whether a multiple rest measure was divided where the draw range of multiRestsDrawRange begins or ends. */
    private multiRestDividedAtDrawRange: boolean = false;
    /** Each column by measureListIndex when the score has staff scale variants. Set by calculateXLayout(). */
    private staffScaleColumnWidths: Map<number, IStaffScaleColumnWidths> = new Map<number, IStaffScaleColumnWidths>();
    /** Columns to reformat after another combination was measured. */
    private staffScaleColumnsLaidOut: Set<number> = new Set<number>();

    private abstractNotImplementedErrorMessage: string = "abstract, not implemented";

    protected get leadSheet(): boolean {
        return this.graphicalMusicSheet.LeadSheet;
    }

    protected static setMeasuresMinStaffEntriesWidth(measures: GraphicalMeasure[], minimumStaffEntriesWidth: number): void {
        for (let idx: number = 0, len: number = measures.length; idx < len; ++idx) {
            const measure: GraphicalMeasure = measures[idx];
            if (measure) {
                measure.minimumStaffEntriesWidth = minimumStaffEntriesWidth;
            }
        }
    }

    public initialize(graphicalMusicSheet: GraphicalMusicSheet): void {
        this.graphicalMusicSheet = graphicalMusicSheet;
        this.rules = graphicalMusicSheet.ParentMusicSheet.Rules;
        this.rules.clearMusicSheetObjects();
        this.prepareGraphicalMusicSheet();
        //this.calculate();
    }

    /**
     * Build the 2D [[GraphicalMeasure]] list needed for the [[MusicSheetCalculator]].
     * Internally it creates [[GraphicalMeasure]]s, [[GraphicalStaffEntry]]'s and [[GraphicalNote]]s.
     */
    public prepareGraphicalMusicSheet(): void {
        // Clear the stored system images dict - all systems have to be redrawn.
        // Not necessary now. TODO Check
        // this.graphicalMusicSheet.SystemImages.length = 0;
        const musicSheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;

        this.staffEntriesWithGraphicalTies = [];
        this.staffEntriesWithOrnaments = [];
        this.staffEntriesWithChordSymbols = [];
        this.staffLinesWithLyricWords = [];
        // this.staffLinesWithGraphicalExpressions = [];

        this.graphicalMusicSheet.Initialize();
        // the notes' pitches are transposed when their graphical notes are created (checkNoteForAccidental()), the tablature frets here
        TabFretTransposer.transposeFrets(musicSheet, this.rules.TransposeCalculator !== undefined,
            this.rules.TabTransposeMaxFret);
        const measureList: GraphicalMeasure[][] = this.graphicalMusicSheet.MeasureList;

        // one AccidentalCalculator for each Staff (regardless of Instrument)
        const accidentalCalculators: AccidentalCalculator[] = this.createAccidentalCalculators();

        // List of Active ClefInstructions
        const activeClefs: ClefInstruction[] = this.graphicalMusicSheet.initializeActiveClefs();

        // LyricWord - GraphicalLyricWord Lists
        const lyricWords: LyricWord[] = [];

        const completeNumberOfStaves: number = musicSheet.getCompleteNumberOfStaves();

        // Octave Shifts List
        const openOctaveShifts: OctaveShiftParams[] = [];

        // TieList - timestampsArray
        for (let i: number = 0; i < completeNumberOfStaves; i++) {
            openOctaveShifts.push(undefined);
        }

        // Start without wanted stem directions, like the first calculation after loading: calculateStemDirectionFromVoices()
        //   leaves the direction unset where it forces none (pitch-based stems), so updateGraphic() kept the previous
        //   calculation's there, e.g. the stems down of a secondary voice alone in its measure after
        //   AutoStemSecondaryVoicesWhenAloneInMeasure was turned on, or the MusicXML's stems after SetWantedStemDirectionByXml
        //   was turned off.
        for (const sourceMeasure of musicSheet.SourceMeasures) {
            for (const container of sourceMeasure.VerticalSourceStaffEntryContainers) {
                for (const staffEntry of container.StaffEntries) {
                    for (const voiceEntry of staffEntry?.VoiceEntries ?? []) {
                        voiceEntry.WantedStemDirection = StemDirectionType.Undefined;
                    }
                }
            }
        }

        // Start from the multiple rest measures given in the MusicXML: the source measures still have the ones of the previous
        //   calculation when updateGraphic() follows e.g. a change of RenderMultipleRestMeasures or of an instrument's visibility.
        for (const sourceMeasure of musicSheet.SourceMeasures) {
            sourceMeasure.multipleRestMeasures = sourceMeasure.multipleRestMeasuresXml;
            sourceMeasure.isReducedToMultiRest = false;
            sourceMeasure.multipleRestMeasureNumber = 0;
        }
        // A staff becomes a tablature staff at its first measure with a TAB clef (see createGraphicalMeasure()): start from
        //   the clefs again. With the previous calculation's Staff.isTab, all measures of the staff became tablature
        //   measures, also the ones before the TAB clef.
        for (const staff of musicSheet.Staves) {
            staff.isTab = false;
        }
        // The multiple rest measures begin with the first measure to draw and end with the last one (EngravingRules.MinMeasureToDrawIndex
        //   and MaxMeasureToDrawIndex, e.g. from drawFromMeasureNumber): the layout begins with the first one, and the measures inside a
        //   multiple rest measure have no graphical measures, so nothing was drawn when the draw range began inside one, and one going on
        //   after the last measure to draw showed measures that aren't drawn. See also multiRestsFitDrawRange().
        //   A first measure beyond the sheet is its last one, as in calculateMusicSystems().
        const lastSheetMeasureIndex: number = musicSheet.SourceMeasures.length - 1;
        this.multiRestsDrawRange = [Math.min(this.rules.MinMeasureToDrawIndex, lastSheetMeasureIndex),
            Math.min(this.rules.MaxMeasureToDrawIndex, lastSheetMeasureIndex)];
        this.multiRestDividedAtDrawRange = false;
        /** The measures before which a multiple rest measure ends because of the draw range. */
        const drawRangeBoundaries: number[] = [this.multiRestsDrawRange[0], this.multiRestsDrawRange[1] + 1];
        // Draw-range and visible XML size boundaries split rests. Only draw-range splits set multiRestDividedAtDrawRange (see multiRestsFitDrawRange()).
        const restBoundaries: number[] = drawRangeBoundaries.slice();
        if (this.rules.StaffSizeFromXML && this.rules.RenderMultipleRestMeasures) {
            const sizeBoundaries: number[] = musicSheet.SourceMeasures.map((measure: SourceMeasure, index: number): number => index)
                .filter((index: number): boolean => index > 0 && this.staffSizeXMLChangesAt(index));
            if (sizeBoundaries.length > 0) {
                restBoundaries.push(...sizeBoundaries);
                restBoundaries.sort((a: number, b: number): number => a - b);
            }
        }

        // go through all SourceMeasures (taking into account normal SourceMusicParts and Repetitions)
        const staffScaleVariantScales: number[][] = this.getStaffScaleVariantScales();
        for (let idx: number = 0, len: number = musicSheet.SourceMeasures.length; idx < len; ++idx) {
            const sourceMeasure: SourceMeasure = musicSheet.SourceMeasures[idx];
            if (sourceMeasure.multipleRestMeasures > 1 && this.rules.RenderMultipleRestMeasures) {
                this.divideMultiRestAtBoundaries(idx, restBoundaries, drawRangeBoundaries);
            }
            const graphicalMeasures: GraphicalMeasure[] = this.createGraphicalMeasuresForSourceMeasure(
                sourceMeasure,
                accidentalCalculators,
                lyricWords,
                openOctaveShifts,
                activeClefs,
                sourceMeasure.multipleRestMeasures > 0 && this.rules.RenderMultipleRestMeasures ? undefined : staffScaleVariantScales[idx]
            );
            measureList.push(graphicalMeasures);
            if (sourceMeasure.multipleRestMeasures > 0 && this.rules.RenderMultipleRestMeasures) {
                // multiRest given in XML, skip the next measures included
                sourceMeasure.isReducedToMultiRest = true;
                sourceMeasure.multipleRestMeasureNumber = 1;
                const measuresToSkip: number = sourceMeasure.multipleRestMeasures - 1;
                // console.log(`skipping ${measuresToSkip} measures for measure #${sourceMeasure.MeasureNumber}.`);
                idx += measuresToSkip;
                for (let idx2: number = 1; idx2 <= measuresToSkip; idx2++) {
                    const nextMeasureIndex: number = musicSheet.SourceMeasures.indexOf(sourceMeasure) + idx2;
                    // note that if there are pickup measures in the sheet, the measure index is not MeasureNumber - 1.
                    //   (if first measure in the sheet is a pickup measure, its index and measure number will be 0)
                    if (nextMeasureIndex >= musicSheet.SourceMeasures.length) {
                        break; // shouldn't happen, but for safety.
                    }
                    const nextSourceMeasure: SourceMeasure = musicSheet.SourceMeasures[nextMeasureIndex];
                    // TODO handle the case that a measure after the first multiple rest measure can't be reduced
                    nextSourceMeasure.multipleRestMeasureNumber = idx2 + 1;
                    nextSourceMeasure.isReducedToMultiRest = true;
                    measureList.push([undefined]);
                    // TODO we could push an object here or push nothing entirely,
                    //   but then the index doesn't correspond to measure numbers anymore.
                    // the measure gets no graphical measures, but a clef change at its end applies to the measures after it
                    for (let staffIndex: number = 0; staffIndex < nextSourceMeasure.CompleteNumberOfStaves; staffIndex++) {
                        this.updateActiveClefAtMeasureEnd(nextSourceMeasure, staffIndex, activeClefs);
                    }
                }
            }
        }

        if (this.rules.AutoGenerateMultipleRestMeasuresFromRestMeasures && this.rules.RenderMultipleRestMeasures) {
            //track number of multirests
            let beginMultiRestMeasure: SourceMeasure = undefined;
            let multiRestCount: number = 0;
            //go through all source measures again. Need to calc auto-multi-rests
            for (let idx: number = 0, len: number = musicSheet.SourceMeasures.length; idx < len; ++idx) {
                const sourceMeasure: SourceMeasure = musicSheet.SourceMeasures[idx];
                // console.log(sourceMeasure.MeasureNumber + " can be reduced: " + sourceMeasure.canBeReducedToMultiRest());
                const canBeReduced: boolean = !sourceMeasure.isReducedToMultiRest && sourceMeasure.canBeReducedToMultiRest();
                const drawRangeBoundary: boolean = drawRangeBoundaries.includes(idx);
                if (multiRestCount > 0 && canBeReduced && drawRangeBoundary) {
                    // (also when the sequence ends here for another reason: then multiRestsFitDrawRange() makes them again needlessly)
                    this.multiRestDividedAtDrawRange = true;
                }
                if (multiRestCount > 0 && (!canBeReduced || restBoundaries.includes(idx) ||
                    this.multiRestSequenceEndsBefore(sourceMeasure, musicSheet.SourceMeasures[idx - 1]))) {
                    if (multiRestCount > 1) { //Actual multirest sequence just happened. Process
                        beginMultiRestMeasure.multipleRestMeasures = multiRestCount;
                        //regen graphical measures for this source measure
                        const graphicalMeasures: GraphicalMeasure[] = this.createGraphicalMeasuresForSourceMeasure(
                            beginMultiRestMeasure,
                            accidentalCalculators,
                            lyricWords,
                            openOctaveShifts,
                            activeClefs
                        );
                        measureList[beginMultiRestMeasure.measureListIndex] = graphicalMeasures;
                    } //else had a potential multirest sequence, but didn't pan out. only one measure was rests
                    multiRestCount = 0;
                    beginMultiRestMeasure = undefined;
                }
                if (canBeReduced) {
                    //we've already been initialized, we are in the midst of a multirest sequence
                    if (multiRestCount > 0) {
                        beginMultiRestMeasure.isReducedToMultiRest = true;
                        beginMultiRestMeasure.multipleRestMeasureNumber = 1;
                        multiRestCount++;
                        sourceMeasure.multipleRestMeasureNumber = multiRestCount;
                        sourceMeasure.isReducedToMultiRest = true;
                        //clear out these measures. We know now that we are in multirest mode
                        for (let idx2: number = 0; idx2 < measureList[idx].length; idx2++) {
                            measureList[idx][idx2] = undefined;
                        }
                    } else { //else this is the (potential) beginning
                        beginMultiRestMeasure = sourceMeasure;
                        multiRestCount = 1;
                    }
                }
            }
            //If we reached the end of the sheet and have pending multirest measure, process
            if (multiRestCount > 1) {
                beginMultiRestMeasure.multipleRestMeasures = multiRestCount;
                beginMultiRestMeasure.isReducedToMultiRest = true;
                //regen graphical measures for this source measure
                const graphicalMeasures: GraphicalMeasure[] = this.createGraphicalMeasuresForSourceMeasure(
                    beginMultiRestMeasure,
                    accidentalCalculators,
                    lyricWords,
                    openOctaveShifts,
                    activeClefs
                );
                measureList[beginMultiRestMeasure.measureListIndex] = graphicalMeasures;
                multiRestCount = 0;
                beginMultiRestMeasure = undefined;
            }
        }

        const staffIsPercussionArray: Array<boolean> =
                        activeClefs.map(clef => (clef.ClefType === ClefEnum.percussion));

        this.handleStaffEntries(staffIsPercussionArray);
        this.handleStaffScaleVariants();
        this.calculateVerticalContainersList();
        this.setIndicesToVerticalGraphicalContainers();
    }

    /** Whether the measure ends with a clef change (for the next measure, see InstrumentReader) in a staff that is shown. */
    private endsWithClefChangeInVisibleStaff(sourceMeasure: SourceMeasure): boolean {
        const musicSheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;
        return sourceMeasure.LastInstructionsStaffEntries.some((staffEntry: SourceStaffEntry, staffIndex: number): boolean =>
            staffEntry?.Instructions.some((instruction: AbstractNotationInstruction): boolean => instruction instanceof ClefInstruction) &&
            musicSheet.getStaffFromIndex(staffIndex).isVisible());
    }

    /**
     * Whether a sequence of rest measures that becomes a multiple rest measure (AutoGenerateMultipleRestMeasuresFromRestMeasures)
     * ends before the given rest measure, which can begin the next sequence.
     * A multiple rest measure only shows what its first measure begins with, and the barline and clef change its last measure
     * ends with (see MusicSystemBuilder.getEndInstructionsStaffEntry()),
     * so the sequence ends before a key change or a time signature, a rehearsal mark, and a system or page break from the XML
     * that the layout follows (see MusicSystemBuilder.buildMusicSystems()),
     * and after a double, final or heavy-heavy barline (the other barline styles are drawn like a regular one,
     * see VexFlowMeasure.addMeasureLine()) and after a clef change, which is drawn before the barline.
     * @param previousMeasure the last measure of the sequence
     */
    private multiRestSequenceEndsBefore(sourceMeasure: SourceMeasure, previousMeasure: SourceMeasure): boolean {
        const barline: SystemLinesEnum = previousMeasure.endingBarStyleEnum;
        return sourceMeasure.hasBeginInstructions() || sourceMeasure.rehearsalExpression !== undefined ||
            this.rules.NewSystemAtXMLNewSystemAttribute && sourceMeasure.printNewSystemXml ||
            (this.rules.NewPageAtXMLNewPageAttribute || this.rules.NewSystemAtXMLNewPageAttribute) && sourceMeasure.printNewPageXml ||
            barline === SystemLinesEnum.DoubleThin || barline === SystemLinesEnum.ThinBold || barline === SystemLinesEnum.DoubleBold ||
            this.endsWithClefChangeInVisibleStaff(previousMeasure);
    }

    /** Whether an effective XML staff size changes at this measure. */
    private staffSizeXMLChangesAt(index: number): boolean {
        return this.graphicalMusicSheet.ParentMusicSheet.Staves.some((staff: Staff): boolean =>
            staff.isVisible() && staff.usesStaffSizeXMLChanges(this.rules) &&
            staff.getEffectiveScale(this.rules, index) !== staff.getEffectiveScale(this.rules, index - 1));
    }

    /**
     * Divides the multiple rest measure of the MusicXML (`<multiple-rest>`) beginning with a draw-range or XML staff size boundary
     * inside it (see prepareGraphicalMusicSheet()): the measure at the first boundary inside it begins the rest of it, which is divided
     * again there if needed. A part of one measure is drawn as the rest measure it is.
     * @param measureIndex the first measure of the multiple rest measure
     * @param boundaries the measures before which a multiple rest measure ends for the draw range or a visible XML staff size change
     * @param drawRangeBoundaries the draw-range ones among them; only a split at one sets multiRestDividedAtDrawRange
     */
    private divideMultiRestAtBoundaries(measureIndex: number, boundaries: number[], drawRangeBoundaries: number[]): void {
        const sourceMeasures: SourceMeasure[] = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures;
        // the measure after its last one (a multiple rest measure of the MusicXML can be longer than the measures left)
        const endIndex: number = Math.min(measureIndex + sourceMeasures[measureIndex].multipleRestMeasures, sourceMeasures.length);
        const boundary: number = boundaries.find((index: number): boolean => measureIndex < index && index < endIndex);
        if (boundary === undefined) {
            return;
        }
        const partLength: (measures: number) => number = (measures: number): number => measures > 1 ? measures : 0;
        sourceMeasures[measureIndex].multipleRestMeasures = partLength(boundary - measureIndex);
        sourceMeasures[boundary].multipleRestMeasures = partLength(endIndex - boundary);
        this.multiRestDividedAtDrawRange ||= drawRangeBoundaries.includes(boundary);
    }

    /**
     * Whether the multiple rest measures fit the draw range from the first to the last measure to draw (source measure indices, see
     * EngravingRules.MinMeasureToDrawIndex and MaxMeasureToDrawIndex): they begin and end with the measures to draw they were made for
     * (see prepareGraphicalMusicSheet()), so they have to be made again (osmd.render() creates the graphic again) for a draw range
     * that begins or ends inside one, or after one was divided for the previous draw range.
     */
    public multiRestsFitDrawRange(firstIndex: number, lastIndex: number): boolean {
        const sourceMeasures: SourceMeasure[] = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures;
        const lastSheetMeasureIndex: number = sourceMeasures.length - 1;
        const first: number = Math.min(firstIndex, lastSheetMeasureIndex);
        const last: number = Math.min(lastIndex, lastSheetMeasureIndex);
        if (first === this.multiRestsDrawRange[0] && last === this.multiRestsDrawRange[1]) {
            return true;
        }
        /** Whether the measure is inside a multiple rest measure, after its first one. */
        const insideMultiRest: (index: number) => boolean = (index: number): boolean => sourceMeasures[index]?.multipleRestMeasureNumber > 1;
        return !this.multiRestDividedAtDrawRange && !insideMultiRest(first) && !insideMultiRest(last + 1);
    }

    /**
     * The main method for the Calculator.
     */
    public calculate(): void {
        this.musicSystems = [];
        this.restoreStaffScaleVariants(); // the system builder chooses them again

        this.clearSystemsAndMeasures();

        // delete graphicalObjects (currently: ties) that will be recalculated, newly create GraphicalObjects streching over a single StaffEntry
        this.clearRecreatedObjects();

        // this.graphicalMusicSheet.initializeActiveClefs(); // could have been changed since last render?

        this.createGraphicalTies();

        // calculate SheetLabelBoundingBoxes
        this.calculateSheetLabelBoundingBoxes();
        this.calculateXLayout(this.graphicalMusicSheet, this.maxInstrNameLabelLength());

        // create List<MusicPage>
        this.graphicalMusicSheet.MusicPages.length = 0;

        // create new MusicSystems and StaffLines (as many as necessary) and populate them with Measures from measureList
        this.calculateMusicSystems();

        // Add some white space at the end of the piece:
        //this.graphicalMusicSheet.MusicPages[0].PositionAndShape.BorderMarginBottom += 9;

        // transform Relative to Absolute Positions
        //This is called for each measure in calculate music systems (calculateLines -> calculateSkyBottomLines)
        GraphicalMusicSheet.transformRelativeToAbsolutePosition(this.graphicalMusicSheet);
    }

    /** Drop the lazy sky/bottom-line reuse cache (call when starting a fresh lazy session). */
    public clearSkyBottomLineCache(): void {
        this.skyBottomLineCache.clear();
    }

    /** Stable per-staff-line key for the lazy sky/bottom-line cache: the system's measure range pins the
     *  system (systems partition the measures), the staff index picks the line within it. Returns undefined
     *  for a staff line with no usable measures (so it is never cached/reused).
     *  The measures are named by their index in SourceMeasures, not their number, which can repeat (e.g. it starts again at 1 after a
     *  final barline with EngravingRules.NewPartAndSystemAfterFinalBarline: a system of the second part got the lines of the
     *  first part's system with the same measure numbers), an extra measure at the system end (a key or time signature of the
     *  next system) by the index of the measure it follows and an "x", as in its SVG group's id. */
    protected skyBottomLineCacheKey(staffLine: StaffLine, staffIndexInSystem: number): string {
        const measures: GraphicalMeasure[] = staffLine.Measures;
        const first: GraphicalMeasure = measures[0];
        const last: GraphicalMeasure = measures[measures.length - 1];
        if (!first || !last) {
            return undefined;
        }
        const measureKey: (measure: GraphicalMeasure) => string = (measure: GraphicalMeasure): string => measure.IsExtraGraphicalMeasure ?
            `${measure.ExtraGraphicalMeasurePreviousMeasure?.parentSourceMeasure?.measureListIndex}x` : `${measure.parentSourceMeasure?.measureListIndex}`;
        return measureKey(first) + ":" + measureKey(last) + ":" + staffIndexInSystem;
    }

    public calculateXLayout(graphicalMusicSheet: GraphicalMusicSheet, maxInstrNameLabelLength: number): void {
        // for each inner List in big Measure List calculate new Positions for the StaffEntries
        // and adjust Measures sizes
        // calculate max measure length for maximum zoom in.

        // let minLength: number = 0; // currently unused
        if (this.graphicalMusicSheet.MeasureList.length > 0) {
            /** list of vertically ordered measures belonging to one bar */
            // let measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[0];
            // let minimumStaffEntriesWidth: number = this.calculateMeasureXLayout(measures);
            // minimumStaffEntriesWidth = this.calculateMeasureWidthFromStaffEntries(measures, minimumStaffEntriesWidth);
            // MusicSheetCalculator.setMeasuresMinStaffEntriesWidth(measures, minimumStaffEntriesWidth);
            // minLength = minimumStaffEntriesWidth * 1.2 + maxInstrNameLabelLength + maxInstructionsLength;
            let maxWidth: number = 0;
            let measures: GraphicalMeasure[];
            let measureWidthFactor: number = 1;
            this.staffScaleColumnWidths.clear();
            this.staffScaleColumnsLaidOut.clear();
            const hasVariants: boolean = this.getMeasuresWithStaffScaleAlternative().length > 0;
            for (let i: number = 0; i < this.graphicalMusicSheet.MeasureList.length; i++) {
                measures = this.graphicalMusicSheet.MeasureList[i];
                // Keep each incoming state when variants can change the preceding column's overflow.
                const carryState: IMeasureWidthCarryState = hasVariants ? this.saveMeasureWidthCarryState() : undefined;
                let minimumStaffEntriesWidth: number = this.calculateMeasureXLayout(measures);
                minimumStaffEntriesWidth = this.calculateMeasureWidthFromStaffEntries(measures, minimumStaffEntriesWidth);
                if (minimumStaffEntriesWidth > maxWidth) {
                    maxWidth = minimumStaffEntriesWidth;
                }
                const globalWidthFactor: number = this.graphicalMusicSheet.ParentMusicSheet.MeasureWidthFactor;
                for (const verticalMeasure of measures) {
                    if (verticalMeasure?.parentSourceMeasure.WidthFactor) { // some of these GraphicalMeasures might be undefined (multi-rest)
                        measureWidthFactor = verticalMeasure.parentSourceMeasure.WidthFactor;
                        break;
                    }
                }
                minimumStaffEntriesWidth *= globalWidthFactor * measureWidthFactor;
                //console.log(`min width for measure ${measures[0].MeasureNumber}: ${minimumStaffEntriesWidth}`);
                MusicSheetCalculator.setMeasuresMinStaffEntriesWidth(measures, minimumStaffEntriesWidth);
                if (carryState) {
                    this.staffScaleColumnWidths.set(i, {
                        carryState, widthFactor: globalWidthFactor * measureWidthFactor,
                        widths: new Map<string, IStaffScaleColumnLayout>([[
                            this.staffScaleColumnKey(measures, carryState),
                            { width: minimumStaffEntriesWidth, outgoing: this.saveMeasureWidthCarryState() }]])
                    });
                }
                // minLength = Math.max(minLength, minimumStaffEntriesWidth * 1.2 + maxInstructionsLength);
            }
            if (this.rules.FixedMeasureWidth) {
                // experimental: use the same measure width for all measures
                //   here we take the maximum measure width for now,
                //   otherwise Vexflow's layout can get completely messed up and place everything on top of each other,
                //   if it gets less width than it says it needs as a minimum for a measure. (formatter.preCalculateMinTotalWidth)
                let targetWidth: number = maxWidth;
                if (this.rules.FixedMeasureWidthFixedValue) {
                    targetWidth = this.rules.FixedMeasureWidthFixedValue;
                }
                for (let i: number = 0; i < this.graphicalMusicSheet.MeasureList.length; i++) {
                    measures = this.graphicalMusicSheet.MeasureList[i];
                    if (!this.rules.FixedMeasureWidthUseForPickupMeasures && measures[0]?.parentSourceMeasure.ImplicitMeasure) {
                        // note that measures[0] is undefined for multi-measure rests
                        continue;
                    }
                    MusicSheetCalculator.setMeasuresMinStaffEntriesWidth(measures, targetWidth);
                }
            }
        }
        // this.graphicalMusicSheet.MinAllowedSystemWidth = minLength; // currently unused
    }

    /**
     * The minimum staff entries width of a column with the measures the system builder chose, some of them staff scale
     * variants (GraphicalMeasure.StaffScaleAlternative). Calculated on the first request for each combination, from the width
     * carry state before the column. Sets it on the chosen measures and records the chosen outgoing carry.
     * @param chosen the column's visible measures, as the system builder chose them
     * @internal
     */
    public recordStaffScaleColumnWidth(chosen: GraphicalMeasure[]): void {
        const index: number = chosen.find((measure: GraphicalMeasure): boolean => !!measure)?.parentSourceMeasure?.measureListIndex;
        const column: IStaffScaleColumnWidths = this.staffScaleColumnWidths.get(index);
        if (!column) {
            return;
        }
        const incoming: IMeasureWidthCarryState = this.staffScaleColumnWidths.get(index - 1)?.outgoing ?? column.carryState;
        // the measure list holds the main measures while the systems are built
        const measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[index].map((measure: GraphicalMeasure): GraphicalMeasure =>
            measure?.StaffScaleAlternative && chosen.includes(measure.StaffScaleAlternative) ? measure.StaffScaleAlternative : measure);
        const key: string = this.staffScaleColumnKey(measures, incoming);
        let cached: IStaffScaleColumnLayout = column.widths.get(key);
        if (!cached) {
            const carryState: IMeasureWidthCarryState = this.saveMeasureWidthCarryState();
            this.restoreMeasureWidthCarryState(incoming);
            let width: number = this.calculateMeasureWidthFromStaffEntries(measures, this.calculateMeasureXLayout(measures));
            const outgoing: IMeasureWidthCarryState = this.saveMeasureWidthCarryState();
            this.restoreMeasureWidthCarryState(carryState);
            width *= column.widthFactor;
            cached = { width, outgoing };
            column.widths.set(key, cached);
            this.staffScaleColumnsLaidOut.add(index); // applyStaffScaleVariants() formats the column again
        }
        column.outgoing = cached.outgoing;
        MusicSheetCalculator.setMeasuresMinStaffEntriesWidth(chosen, cached.width);
    }

    /** A cache key for the column's variants and each staff's lyric and chord overflow. */
    private staffScaleColumnKey(measures: GraphicalMeasure[], state: IMeasureWidthCarryState): string {
        return measures.map((measure: GraphicalMeasure): string => measure?.IsStaffScaleVariant ? "v" : "m").join("") +
            JSON.stringify(this.graphicalMusicSheet.ParentMusicSheet.Staves.map((staff: Staff): number[][] =>
                [state.lyrics.get(staff), state.chords.get(staff)]));
    }

    public calculateMeasureWidthFromStaffEntries(measuresVertical: GraphicalMeasure[], oldMinimumStaffEntriesWidth: number): number {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected formatMeasures(): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Calculates the x layout of the staff entries within the staff measures belonging to one source measure.
     * All staff entries are x-aligned throughout all the measures.
     * @param measures - The minimum required x width of the source measure
     */
    protected calculateMeasureXLayout(measures: GraphicalMeasure[]): number {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Called for every source measure when generating the list of staff measures for it.
     */
    protected initGraphicalMeasuresCreation(): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected handleBeam(graphicalNote: GraphicalNote, beam: Beam, openBeams: Beam[]): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Check if the tied graphical note belongs to any beams or tuplets and react accordingly.
     * @param tiedGraphicalNote
     * @param beams
     * @param activeClef
     * @param octaveShiftValue
     * @param graphicalStaffEntry
     * @param duration
     * @param openTie
     * @param isLastTieNote
     */
    protected handleTiedGraphicalNote(tiedGraphicalNote: GraphicalNote, beams: Beam[], activeClef: ClefInstruction,
                                      octaveShiftValue: OctaveEnum, graphicalStaffEntry: GraphicalStaffEntry, duration: Fraction,
                                      openTie: Tie, isLastTieNote: boolean): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /** Creates the graphical lyrics of the voice entry at the staff entry.
     *  @param onlyNewVerses true to leave out the verses that the staff entry has lyrics of already, e.g. for the lyrics of a hidden
     *  voice under the visible notes, see handleLyricsOfLeftOutVoices() */
    protected handleVoiceEntryLyrics(voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry,
                                     openLyricWords: LyricWord[], onlyNewVerses: boolean = false): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected handleVoiceEntryOrnaments(ornamentContainer: OrnamentContainer, voiceEntry: VoiceEntry,
                                        graphicalStaffEntry: GraphicalStaffEntry): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected handleVoiceEntryArticulations(articulations: Articulation[],
                                            voiceEntry: VoiceEntry,
                                            staffEntry: GraphicalStaffEntry): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Adds a technical instruction at the given staff entry.
     * @param technicalInstructions
     * @param voiceEntry
     * @param staffEntry
     */
    protected handleVoiceEntryTechnicalInstructions(technicalInstructions: TechnicalInstruction[],
                                                    voiceEntry: VoiceEntry, staffEntry: GraphicalStaffEntry): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }


    protected handleTuplet(graphicalNote: GraphicalNote, tuplet: Tuplet, openTuplets: Tuplet[]): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected layoutVoiceEntry(voiceEntry: VoiceEntry, graphicalNotes: GraphicalNote[],
                               graphicalStaffEntry: GraphicalStaffEntry, hasPitchedNote: boolean): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected layoutStaffEntry(graphicalStaffEntry: GraphicalStaffEntry): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected createGraphicalTie(tie: Tie, startGse: GraphicalStaffEntry, endGse: GraphicalStaffEntry, startNote: GraphicalNote,
                                 endNote: GraphicalNote): GraphicalTie {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected updateStaffLineBorders(staffLine: StaffLine): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Iterate through all Measures and calculates the MeasureNumberLabels.
     * @param musicSystem
     */
    protected calculateMeasureNumberPlacement(musicSystem: MusicSystem): void {
        const staffLine: StaffLine = musicSystem.StaffLines[0];
        if (!staffLine || !staffLine.Measures[0]) {
            log.warn("calculateMeasureNumberPlacement: measure undefined for system.Id " + musicSystem.Id);
            return; // TODO apparently happens in script sometimes (mp #70)
        }
        let previousMeasureNumber: number = staffLine.Measures[0].MeasureNumber;
        let labelOffsetX: number = 0;
        let labelCreated: boolean = false; // whether a measure number label was created for this system yet
        for (let i: number = 0; i < staffLine.Measures.length; i++) {
            const measure: GraphicalMeasure = staffLine.Measures[i];
            let skip: boolean = this.rules.RenderMeasureNumbersOnlyAtSystemStart && i >= 1;
            if (i === 1 && measure.parentSourceMeasure && staffLine.Measures[0].parentSourceMeasure.ImplicitMeasure && !labelCreated) {
                // the first measure (i=0) is implicit and has no number: a pickup measure, or e.g. the second part of a measure split by a repeat.
                //   Then we shouldn't skip the number of this measure (i=1), e.g. measure number 1 after a pickup measure.
                //   Not if this measure is only a courtesy key or time signature at the system end: that extra measure has no source measure and no number.
                skip = false;
                if (this.rules.RenderMeasureNumbersOnlyAtSystemStart) {
                    // it's the only number of the system, so draw it regardless of the measure number interval (MeasureNumberLabelOffset)
                    previousMeasureNumber = measure.MeasureNumber;
                }
            }
            if (skip) {
                return; // no more measures number labels need to be rendered for this system, so we can just return instead of continue.
            }
            if (measure.MeasureNumber === 0 || measure.MeasureNumber === 1) {
                previousMeasureNumber = measure.MeasureNumber;
                // for the first measure, this label still needs to be created. Afterwards, this variable will hold the previous label's measure number.
            }
            if (measure !== staffLine.Measures[0] && this.rules.MeasureNumberLabelXOffset) {
                labelOffsetX = this.rules.MeasureNumberLabelXOffset;
            } else {
                labelOffsetX = 0; // don't offset label for first measure in staffline
            }

            const isFirstMeasureAndNotPrintedOne: boolean = this.rules.UseXMLMeasureNumbers &&
                measure.MeasureNumber === 1 && measure.parentSourceMeasure.getPrintedMeasureNumber() !== 1;
            // Implicit measures (a pickup measure, or implicit="yes" in the MusicXML - e.g. measures without a meter
            // like in Satie's Gnossiennes) don't show a measure number by default, as per the MusicXML standard.
            // (parentSourceMeasure is undefined for extra instruction-only measures, e.g. mid-system clef changes.)
            const sourceMeasure: SourceMeasure = measure.parentSourceMeasure;
            const measureIsImplicit: boolean = sourceMeasure !== undefined &&
                (sourceMeasure.ImplicitMeasure || sourceMeasure.ImplicitMeasureFromXml);
            const renderNumberForImplicit: boolean = !measureIsImplicit || this.rules.RenderMeasureNumbersForImplicitMeasures;
            if (((measure.MeasureNumber === previousMeasureNumber ||
                measure.MeasureNumber >= previousMeasureNumber + this.rules.MeasureNumberLabelOffset) ||
                isFirstMeasureAndNotPrintedOne) &&
                renderNumberForImplicit) {
                if (measure.MeasureNumber !== 1 ||
                    (measure.MeasureNumber === 1 && measure !== staffLine.Measures[0]) ||
                    isFirstMeasureAndNotPrintedOne
                    ) {
                    this.calculateSingleMeasureNumberPlacement(measure, staffLine, musicSystem, labelOffsetX);
                    labelCreated = true;
                }
                previousMeasureNumber = measure.MeasureNumber;
            }
        }
    }

    /// <summary>
    /// This method calculates a single MeasureNumberLabel and adds it to the graphical label list of the music system
    /// </summary>
    /// <param name="measure"></param>
    /// <param name="staffLine"></param>
    /// <param name="musicSystem"></param>
    private calculateSingleMeasureNumberPlacement(measure: GraphicalMeasure, staffLine: StaffLine, musicSystem: MusicSystem,
                                                  labelOffsetX: number = 0): void {
        const labelNumber: string = measure.parentSourceMeasure.getPrintedMeasureNumber().toString();
        const label: Label = new Label(labelNumber);
        // maybe give rules as argument instead of just setting fontStyle and maybe other settings manually afterwards
        const graphicalLabel: GraphicalLabel = new GraphicalLabel(label, this.rules.MeasureNumberLabelHeight,
                                                                  TextAlignmentEnum.LeftBottom, this.rules);
        graphicalLabel.SVGClass = "osmd-measure-number";

        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;

        // calculate LabelBoundingBox and set PSI parent
        graphicalLabel.setLabelPositionAndShapeBorders();
        graphicalLabel.PositionAndShape.Parent = musicSystem.PositionAndShape;

        // calculate relative Position
        const relativeX: number = staffLine.PositionAndShape.RelativePosition.x +
            measure.PositionAndShape.RelativePosition.x - graphicalLabel.PositionAndShape.BorderMarginLeft +
            labelOffsetX;
        let relativeY: number;

        // and the corresponding SkyLine indices
        let start: number = relativeX;
        let end: number = relativeX - graphicalLabel.PositionAndShape.BorderLeft + graphicalLabel.PositionAndShape.BorderRight;

        start -= staffLine.PositionAndShape.RelativePosition.x;
        end -= staffLine.PositionAndShape.RelativePosition.x;

        // correct for hypersensitive collision checks, notes having skyline extend too far to left and right.
        //   getSkyLineMinInRange() also reads the sample after the range: at a system start, the top of the clef under
        //   the end of the number is only in that sample.
        const startCollisionCheck: number = start + 0.5;
        const endCollisionCheck: number = end - 0.5;

        // get the minimum corresponding SkyLine value
        const skyLineMinValue: number = skyBottomLineCalculator.getSkyLineMinInRange(startCollisionCheck, endCollisionCheck);

        if (measure === staffLine.Measures[0]) {
            // must take into account possible MusicSystem Brackets
            let minBracketTopBorder: number = 0;
            if (musicSystem.GroupBrackets.length > 0) {
                for (const groupBracket of musicSystem.GroupBrackets) {
                    minBracketTopBorder = Math.min(minBracketTopBorder, groupBracket.PositionAndShape.BorderTop);
                }
            } else if (measure.ParentStaff.ParentInstrument.Parent) { // Parent InstrumentalGroup
                // note that GroupBracket creation is currently done after measure number creation, so we have to check it indirectly.
                minBracketTopBorder = -1;
            }
            relativeY = Math.min(skyLineMinValue, minBracketTopBorder);
        } else {
            relativeY = skyLineMinValue;
        }

        relativeY = Math.min(0, relativeY);

        graphicalLabel.PositionAndShape.RelativePosition = new PointF2D(relativeX, relativeY);
        musicSystem.MeasureNumberLabels.push(graphicalLabel);
    }
    //So we can apply slurs first, then do these
    private calculateMeasureNumberSkyline(musicSystem: MusicSystem): void {
        const staffLine: StaffLine = musicSystem.StaffLines[0];
        for(const measureNumberLabel of musicSystem.MeasureNumberLabels) {
            // and the corresponding SkyLine indices
            let start: number = measureNumberLabel.PositionAndShape.RelativePosition.x;
            let end: number = start - measureNumberLabel.PositionAndShape.BorderLeft + measureNumberLabel.PositionAndShape.BorderRight;
            start -= staffLine.PositionAndShape.RelativePosition.x;
            end -= staffLine.PositionAndShape.RelativePosition.x;
            staffLine.SkyBottomLineCalculator.updateSkyLineInRange(start, end,
                measureNumberLabel.PositionAndShape.RelativePosition.y + measureNumberLabel.PositionAndShape.BorderMarginTop);
        }
    }

    /**
     * Calculate the shape (Bézier curve) for this tie.
     * @param tie
     * @param tieIsAtSystemBreak
     */
    protected layoutGraphicalTie(tie: GraphicalTie, tieIsAtSystemBreak: boolean, isTab: boolean): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Lays out a tie into a note that ends a tie without a start note (see Note.TieStopWithoutStartDirection).
     * @param endNote The note the tie ends at.
     */
    protected layoutTieWithoutStartNote(endNote: GraphicalNote): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Calculate the Lyrics YPositions for a single [[StaffLine]].
     * @param staffLine
     * @param lyricVersesNumber
     */
    protected calculateSingleStaffLineLyricsPosition(staffLine: StaffLine, lyricVersesNumber: string[]): GraphicalStaffEntry[] {
        let numberOfVerses: number = 0;
        const scale: number = staffLine.Scale; // lyrics scale with the staff
        let lyricsStartYPosition: number = staffLine.RulesStaffHeight; // Add offset to prevent collision
        const relevantVerseNumbers: Map<string, boolean> = new Map<string, boolean>();
        const lyricsStaffEntriesList: GraphicalStaffEntry[] = [];
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
        /** The verses with a lyric before the current staff entry in the staff line. */
        const versesStarted: Set<string> = new Set<string>();

        // first find maximum Ycoordinate for the whole StaffLine
        let len: number = staffLine.Measures.length;
        for (let idx: number = 0; idx < len; ++idx) {
            const measure: GraphicalMeasure = staffLine.Measures[idx];
            const measureRelativePosition: PointF2D = measure.PositionAndShape.RelativePosition;
            const len2: number = measure.staffEntries.length;
            for (let idx2: number = 0; idx2 < len2; ++idx2) {
                const staffEntry: GraphicalStaffEntry = measure.staffEntries[idx2];

                // Collect relevant verse numbers
                const len3: number = staffEntry.LyricsEntries.length;
                for (let idx3: number = 0; idx3 < len3; ++idx3) {
                    const lyricsEntry: LyricsEntry = staffEntry.LyricsEntries[idx3].LyricsEntry;
                    relevantVerseNumbers[lyricsEntry.VerseNumber] = lyricsEntry.IsChorus;
                }

                if (len3 > 0) {
                    lyricsStaffEntriesList.push(staffEntry);
                    numberOfVerses = Math.max(numberOfVerses, staffEntry.LyricsEntries.length);

                    // a lyric starting its verse in the staff line gets its verse number left of it, like the first lyric
                    //   of the verse in the staff, e.g. at the start of a system in a hymn repeating the verse numbers
                    for (const lyricEntry of staffEntry.LyricsEntries) {
                        lyricEntry.moveLeadingNumberLeftOfLyricInStaffLine(
                            (lyricsEntry: LyricsEntry): boolean => !versesStarted.has(lyricsEntry.VerseNumber));
                    }
                    for (const lyricEntry of staffEntry.LyricsEntries) {
                        versesStarted.add(lyricEntry.LyricsEntry.VerseNumber);
                    }

                    // Position of Staffentry relative to StaffLine
                    const staffEntryPositionX: number = staffEntry.PositionAndShape.RelativePosition.x +
                        measureRelativePosition.x;

                    let minMarginLeft: number = Number.MAX_VALUE;
                    let maxMarginRight: number = Number.MIN_VALUE;

                    // if more than one LyricEntry in StaffEntry, find minMarginLeft, maxMarginRight of all corresponding Labels
                    for (let i: number = 0; i < staffEntry.LyricsEntries.length; i++) {
                        const lyricsEntryLabel: GraphicalLabel = staffEntry.LyricsEntries[i].GraphicalLabel;
                        // where the label is, relative to its staff entry: e.g. left-aligned lyrics start 1 unit left of it (GraphicalLyricEntry)
                        const labelX: number = staffEntryPositionX + lyricsEntryLabel.PositionAndShape.RelativePosition.x;
                        minMarginLeft = Math.min(minMarginLeft, labelX + lyricsEntryLabel.PositionAndShape.BorderMarginLeft);
                        maxMarginRight = Math.max(maxMarginRight, labelX + lyricsEntryLabel.PositionAndShape.BorderMarginRight);
                    }

                    // check BottomLine in this range and take the maximum between the two values
                    const bottomLineMax: number = skyBottomLineCalculator.getBottomLineMaxInRange(minMarginLeft, maxMarginRight);
                    lyricsStartYPosition = Math.max(lyricsStartYPosition, bottomLineMax + this.rules.LyricsYMarginToBottomLine * scale);
                }
            }
        }

        let maxPosition: number = 0;
        // iterate again through the Staffentries with LyricEntries
        len = lyricsStaffEntriesList.length;
        for (const staffEntry of lyricsStaffEntriesList) {

            // Filter verse numbers
            const filteredLyricVersesNumber: string[] = [];
            let isChorus: boolean = true;
            for (let i: number = 0; i < staffEntry.LyricsEntries.length; i++) {
                isChorus &&= staffEntry.LyricsEntries[i].LyricsEntry.IsChorus;
            }
            for (const lyricVerseNumber of lyricVersesNumber){
                if (relevantVerseNumbers[lyricVerseNumber] === isChorus) {
                    filteredLyricVersesNumber.push(lyricVerseNumber);
                }
            }

            // set LyricEntryLabel RelativePosition
            for (let i: number = 0; i < staffEntry.LyricsEntries.length; i++) {
                const lyricEntry: GraphicalLyricEntry = staffEntry.LyricsEntries[i];
                const lyricsEntryLabel: GraphicalLabel = lyricEntry.GraphicalLabel;

                // read the verseNumber and get index of this number in the sorted LyricVerseNumbersList of Instrument
                // eg verseNumbers: 2,3,4,6 => 1,2,3,4
                const verseNumber: string = lyricEntry.LyricsEntry.VerseNumber;
                const sortedLyricVerseNumberIndex: number = filteredLyricVersesNumber.indexOf(verseNumber);
                const firstPosition: number = lyricsStartYPosition + this.rules.LyricsHeight * scale + this.rules.VerticalBetweenLyricsDistance * scale +
                    this.rules.LyricsYOffsetToStaffHeight * scale;

                // Y-position calculated according to aforementioned mapping
                const position: number = firstPosition +
                    (this.rules.VerticalBetweenLyricsDistance + this.rules.LyricsHeight) * scale * sortedLyricVerseNumberIndex;
                // TODO not sure what this leadsheet lyrics positioning was supposed to be, but it seems to ALWAYS put the lyrics inside the stafflines now.
                // if (this.leadSheet) {
                //     position = 3.4 + (this.rules.VerticalBetweenLyricsDistance + this.rules.LyricsHeight) * (sortedLyricVerseNumberIndex);
                // }
                const previousRelativeX: number = lyricsEntryLabel.PositionAndShape.RelativePosition.x;
                // the label is placed by its bottom: a lyric with line breaks starts on the line of its verse and goes on below it
                const labelBottom: number = position + lyricEntry.HeightBelowVerseLine;
                lyricsEntryLabel.PositionAndShape.RelativePosition = new PointF2D(previousRelativeX, labelBottom);
                lyricsEntryLabel.Label.fontStyle = lyricEntry.LyricsEntry.FontStyle;
                maxPosition = Math.max(maxPosition, labelBottom);
            }
        }

        // update BottomLine (on the whole StaffLine's length)
        if (lyricsStaffEntriesList.length > 0) {
            const endX: number = staffLine.PositionAndShape.Size.width;
            let startX: number = lyricsStaffEntriesList[0].PositionAndShape.RelativePosition.x +
                lyricsStaffEntriesList[0].PositionAndShape.BorderMarginLeft +
                lyricsStaffEntriesList[0].parentMeasure.PositionAndShape.RelativePosition.x;
            startX = startX > endX ? endX : startX;
            skyBottomLineCalculator.updateBottomLineInRange(startX, endX, maxPosition);
        }
        return lyricsStaffEntriesList;
    }

    /**
     * calculates the dashes of lyric words and the extending underscore lines of syllables sung on more than one note.
     * @param lyricsStaffEntries
     */
    protected calculateLyricsExtendsAndDashes(lyricsStaffEntries: GraphicalStaffEntry[]): void {
        // iterate again to create now the extend lines and dashes for words
        for (let idx: number = 0, len: number = lyricsStaffEntries.length; idx < len; ++idx) {
            const staffEntry: GraphicalStaffEntry = lyricsStaffEntries[idx];
            // set LyricEntryLabel RelativePosition
            for (let i: number = 0; i < staffEntry.LyricsEntries.length; i++) {
                const lyricEntry: GraphicalLyricEntry = staffEntry.LyricsEntries[i];
                // calculate LyricWord's Dashes and underscoreLine
                if (lyricEntry.ParentLyricWord &&
                    lyricEntry.ParentLyricWord.GraphicalLyricsEntries[lyricEntry.ParentLyricWord.GraphicalLyricsEntries.length - 1] !== lyricEntry) {
                    this.calculateSingleLyricWord(lyricEntry);
                }
                // calculate the underscore line extend if needed
                if (lyricEntry.LyricsEntry.extend) {
                    this.calculateLyricExtend(lyricEntry);
                }
            }
        }
    }

    /**
     * Calculate a single OctaveShift for a [[MultiExpression]].
     * @param sourceMeasure
     * @param multiExpression
     * @param measureIndex
     * @param staffIndex
     */
    protected calculateSingleOctaveShift(sourceMeasure: SourceMeasure, multiExpression: MultiExpression,
                                         measureIndex: number, staffIndex: number): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /**
     * Calculate a single Pedal for a [[MultiExpression]].
     * @param sourceMeasure
     * @param multiExpression
     * @param measureIndex
     * @param staffIndex
     */
    protected abstract calculateSinglePedal(sourceMeasure: SourceMeasure, multiExpression: MultiExpression,
        measureIndex: number, staffIndex: number): void;

    /**
     * Updates the bottom lines with the space the pedals take, after all of them are placed by calculateSinglePedal().
     */
    protected abstract updateBottomLinesWithPedals(): void;

    /**
     * Calculate a single Wavy Line for a [[MultiExpression]].
     * @param sourceMeasure
     * @param multiExpression
     * @param measureIndex
     * @param staffIndex
     */
    protected abstract calculateSingleWavyLine(sourceMeasure: SourceMeasure, multiExpression: MultiExpression,
        measureIndex: number, staffIndex: number): void;

    /**
     * Calculate all the textual [[RepetitionInstruction]]s (e.g. dal segno) for a single [[SourceMeasure]].
     * @param repetitionInstruction
     * @param measureIndex
     */
    protected calculateWordRepetitionInstruction(repetitionInstruction: RepetitionInstruction,
                                                 measureIndex: number): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    /** Position the ending brackets above the repetition instructions, once all their measures have been laid out. */
    protected layoutVoltas(): void {
        return;
    }

    /**
     * Calculate all the Mood and Unknown Expressions for a single [[MultiExpression]]: its words, drawn together in one label.
     * A verbal crescendo or diminuendo at the same position (e.g. "cresc.") is not part of the label: it's drawn as a dynamic
     * of its own (see calculateDynamicExpressions()).
     * @param multiExpression
     * @param measureIndex
     * @param staffIndex
     */
    protected calculateMoodAndUnknownExpression(multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
        // calculate absolute Timestamp
        const absoluteTimestamp: Fraction = multiExpression.AbsoluteTimestamp;
        const measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[measureIndex];
        let relative: PointF2D = new PointF2D();

        const defaultYXml: number = multiExpression.UnknownList[0]?.defaultYXml;
        const wordsEntries: MultiExpressionEntry[] = multiExpression.EntriesList.filter((entry: MultiExpressionEntry): boolean =>
            entry.expression instanceof MoodExpression || entry.expression instanceof UnknownExpression);
        if (wordsEntries.length > 0) {
        let combinedExprString: string  = "";
        for (const entry of wordsEntries) {
            if (entry.prefix !== "") {
                if (combinedExprString === "") {
                    combinedExprString += entry.prefix;
                } else {
                    combinedExprString += " " + entry.prefix;
                }
            }
            if (combinedExprString === "") {
                combinedExprString += entry.label;
            } else {
                combinedExprString += " " + entry.label;
            }
        }
        const staffLine: StaffLine = measures[staffIndex].ParentStaffLine;
        if (!staffLine) {
            log.debug("MusicSheetCalculator.calculateMoodAndUnknownExpression: staffLine undefined. Returning.");
            return;
        }
        relative = this.getRelativePositionInStaffLineFromTimestamp(absoluteTimestamp, staffIndex, staffLine, staffLine?.isPartOfMultiStaffInstrument());

        if (Math.abs(relative.x - 0) < 0.0001) {
            relative.x = measures[staffIndex].beginInstructionsWidth + this.rules.RhythmRightMargin;
        }

        // words scale with the staff
        const scale: number = staffLine?.Scale ?? 1;
        const fontHeight: number = this.rules.UnknownTextHeight * scale;
        // Placement, font, color and language of the first words: the first entry (getPlacementOfFirstEntry() etc.) can be a
        //   "cresc." with a placement and font of its own.
        const firstWords: AbstractExpression = wordsEntries[0].expression;
        const placement: PlacementEnum = firstWords.Placement;
        const fontStyle: FontStyles = firstWords instanceof UnknownExpression ? firstWords.fontStyle ?? FontStyles.Regular : FontStyles.Italic;
        const insideStaffFromXml: boolean = this.rules.PlaceWordsInsideStafflineFromXml && defaultYXml < 0 && defaultYXml > -50 * scale;
        // on the line of a dynamic at the same time ("più f", "p dolce"), or placed by the sky/bottom line as all labels
        const besideDynamic: GraphicalLabel = insideStaffFromXml ? undefined :
            this.placeWordsBesideSameTimeDynamic(multiExpression, staffLine, measures[staffIndex], combinedExprString,
                                                 fontStyle, placement, fontHeight, firstWords);
        const dashes: Dashes = wordsEntries.find((entry: MultiExpressionEntry): boolean => entry.expression.Dashes !== undefined)?.expression.Dashes;
        const graphLabel: GraphicalLabel  = besideDynamic ?? this.calculateLabel(staffLine,
                                                                relative, combinedExprString,
                                                                fontStyle,
                                                                placement,
                                                                fontHeight,
                                                                undefined,
                                                                undefined,
                                                                dashes ? this.getDashesEndXInStaffLine(dashes, staffLine) : undefined);
        graphLabel.SVGClass = "osmd-words";
        const colorXML: string = firstWords.ColorXML;
        if (this.rules.ExpressionsUseXMLColor && colorXML) {
            graphLabel.ColorXML = colorXML;
        }
        graphLabel.Label.language = firstWords.language;
        if (this.rules.PlaceWordsInsideStafflineFromXml) {
            if (insideStaffFromXml) { // within staffline
                let newY: number = defaultYXml / 10; // OSMD units
                newY += this.rules.PlaceWordsInsideStafflineYOffset * scale;
                graphLabel.PositionAndShape.RelativePosition.y = newY;
            }
        }

        // registers itself in staffLine.AbstractExpressions (pushing it there again drew the words twice)
        const unknownExpression: GraphicalUnknownExpression = new GraphicalUnknownExpression(
            staffLine, graphLabel, placement, measures[staffIndex]?.parentSourceMeasure, multiExpression);
        //    multiExpression); // TODO would be nice to hand over and save reference to original expression,
        //                         but MultiExpression is not an AbstractExpression.
        if (besideDynamic) {
            unknownExpression.updateSkyBottomLine(); // calculateLabel() updates the line for the labels it places
        }
        }
    }

    /**
     * Words and an instantaneous dynamic of the same staff, placement and time are one phrase, engraved on one line, e.g.
     * "più f" or "p dolce": the words go on the dynamic's line, next to it, in the order of the file: the order of the
     * `<direction-type>`s in a `<direction>`, which MusicXML defines as their visual order, or of two `<direction>`s.
     * Before, the words were placed at the bottom (sky) line, which the dynamic had raised there, and went under (over) it,
     * e.g. "f" with "piu" below it (#1913).
     * The dynamic stays at its note. Words before the dynamic reach to the left of it, also across the barline (Gould,
     * Behind Bars, p. 103), words after it to the right. Where the notes, slurs etc. of the measure reach into the words
     * on that line, the words and the dynamic move away from the staff together.
     * The words keep the current placement (under or over the dynamic) where there's no room on the line: at the start of
     * the staff or beyond its end, where the words would run into another expression (a dynamic, wedge or words placed
     * before them), and where the move away from the staff would take the dynamic off the line of words placed beside it
     * before (a second words at the dynamic). Words that the file puts more than a staff space from the dynamic
     * (default-y and relative-y, e.g. a fingering written as words under the dynamic) and words of several lines stay on
     * their own line.
     * @param multiExpression the words' MultiExpression
     * @param measure the words' measure on staffLine
     * @param text the text of the words
     * @param words the first words' expression (its position in the file)
     * @returns the words' label, positioned, or undefined if the words aren't placed beside a dynamic
     */
    protected placeWordsBesideSameTimeDynamic(multiExpression: MultiExpression, staffLine: StaffLine, measure: GraphicalMeasure,
                                              text: string, style: FontStyles, placement: PlacementEnum, fontHeight: number,
                                              words: AbstractExpression): GraphicalLabel {
        if (!this.rules.PlaceWordsBesideSameTimeDynamic || !measure || text.includes("\n") ||
            (placement !== PlacementEnum.Above && placement !== PlacementEnum.Below)) {
            return undefined;
        }
        const dynamic: GraphicalInstantaneousDynamicExpression = this.sameTimeDynamic(staffLine, multiExpression, placement);
        if (!dynamic?.Label) {
            return undefined;
        }
        const dynamicYXml: number = dynamic.InstantaneousDynamic.YPositionXml;
        if (words.YPositionXml !== undefined && dynamicYXml !== undefined && Math.abs(words.YPositionXml - dynamicYXml) > 10) {
            return undefined; // more than a staff space apart in the file (tenths)
        }
        const before: boolean = this.wordsBeforeDynamicInFile(multiExpression, dynamic.InstantaneousDynamic.ParentMultiExpression);
        if (before === undefined) {
            return undefined;
        }
        const graphLabel: GraphicalLabel = this.createExpressionLabel(staffLine, text, style, placement, fontHeight);
        const box: BoundingBox = graphLabel.PositionAndShape;
        const dynamicBox: BoundingBox = dynamic.PositionAndShape;
        const dynamicLeft: number = dynamicBox.RelativePosition.x + dynamicBox.BorderMarginLeft;
        const dynamicRight: number = dynamicBox.RelativePosition.x + dynamicBox.BorderMarginRight;
        const width: number = box.BorderMarginRight - box.BorderMarginLeft;
        // the boxes touch: their margins leave about a word space between the texts
        const wordsLeft: number = before ? dynamicLeft - width : dynamicRight;
        const wordsRight: number = wordsLeft + width;
        // no room before the start of the staff or beyond its end. Under (over) the clef, key and time signature at the
        //   start of a line there is room, e.g. for "piu" before an f at the first note of a line.
        if (wordsLeft < 0 || wordsRight > staffLine.PositionAndShape.Size.width) {
            return undefined;
        }
        // the words' text on the dynamic's baseline
        const dynamicBaseline: number = dynamicBox.RelativePosition.y + dynamic.Label.PositionAndShape.RelativePosition.y +
            MusicSheetCalculator.labelBaselineOffset(dynamic.Label);
        const y: number = dynamicBaseline - MusicSheetCalculator.labelBaselineOffset(graphLabel);
        const wordsRect: number[] = [wordsLeft, wordsRight, y + box.BorderMarginTop, y + box.BorderMarginBottom];
        if (!this.clearOfExpressions(staffLine, wordsRect, dynamic)) {
            return undefined;
        }
        // where the notes, slurs etc. reach into the words (the sky/bottom line, which the expressions placed before raised
        //   too, but those are clear of the words), the words and the dynamic move away from the staff together
        const calculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
        let shift: number = placement === PlacementEnum.Below ?
            Math.max(0, calculator.getBottomLineMaxForLabel(wordsLeft, wordsRight) - wordsRect[2]) :
            Math.min(0, calculator.getSkyLineMinForLabel(wordsLeft, wordsRight) - wordsRect[3]);
        // a rounding error, not a move: e.g. words after a dynamic that the words before it moved onto the bottom line, where
        //   the bottom line is the same under both (the second words' top 3.9999999999999996 at a bottom line of 4)
        if (Math.abs(shift) < 0.001) {
            shift = 0;
        }
        if (shift !== 0) {
            if (dynamic.HasWordsBeside) {
                return undefined; // the move would take the dynamic off the line of the words placed beside it before
            }
            wordsRect[2] += shift;
            wordsRect[3] += shift;
            const dynamicRect: number[] = [dynamicLeft, dynamicRight, dynamicBox.RelativePosition.y + dynamicBox.BorderMarginTop + shift,
                                           dynamicBox.RelativePosition.y + dynamicBox.BorderMarginBottom + shift];
            if (!this.clearOfExpressions(staffLine, wordsRect, dynamic) || !this.clearOfExpressions(staffLine, dynamicRect, dynamic)) {
                return undefined;
            }
            dynamicBox.RelativePosition = new PointF2D(dynamicBox.RelativePosition.x, dynamicBox.RelativePosition.y + shift);
            dynamic.updateSkyBottomLine();
        }
        dynamic.HasWordsBeside = true;
        box.RelativePosition = new PointF2D(wordsLeft - box.BorderMarginLeft, y + shift);
        return graphLabel;
    }

    /** The instantaneous dynamic drawn on staffLine with the given placement at the time of multiExpression (in its measure),
     *  or undefined. */
    private sameTimeDynamic(staffLine: StaffLine, multiExpression: MultiExpression,
                            placement: PlacementEnum): GraphicalInstantaneousDynamicExpression {
        for (const expression of staffLine.AbstractExpressions) {
            if (!(expression instanceof GraphicalInstantaneousDynamicExpression) || expression.Placement !== placement) {
                continue;
            }
            const other: MultiExpression = expression.InstantaneousDynamic?.ParentMultiExpression;
            if (other?.SourceMeasureParent === multiExpression.SourceMeasureParent && other.Timestamp.Equals(multiExpression.Timestamp)) {
                return expression;
            }
        }
        return undefined;
    }

    /** Whether the words come before the dynamic in the file: the reader adds the MultiExpressions of a staff to
     *  SourceMeasure.StaffLinkedExpressions in the order of the file, and a direction's words and dynamic go into
     *  MultiExpressions of their own (see ExpressionReader.createNewMultiExpressionIfNeeded()). Undefined if the two
     *  aren't in the same staff's list. */
    private wordsBeforeDynamicInFile(wordsExpression: MultiExpression, dynamicExpression: MultiExpression): boolean {
        for (const expressions of wordsExpression.SourceMeasureParent.StaffLinkedExpressions) {
            const wordsIndex: number = expressions.indexOf(wordsExpression);
            if (wordsIndex >= 0) {
                const dynamicIndex: number = expressions.indexOf(dynamicExpression);
                return dynamicIndex >= 0 ? wordsIndex < dynamicIndex : undefined;
            }
        }
        return undefined;
    }

    /** Where the baseline of a label's first line of text is, relative to the label's position: the drawer puts the text's
     *  top at the position, shifted up for a bottom or center alignment so that the text is in the label's box, with 0.2
     *  font heights under the last baseline for the descenders (see MusicSheetDrawer.drawLabel()), and draws the text with
     *  its baseline a font height below its top. */
    public static labelBaselineOffset(label: GraphicalLabel): number {
        const fontHeight: number = label.Label.fontHeight;
        const lines: number = Math.max(1, label.TextLines?.length ?? 1);
        const height: number = fontHeight * (0.2 + lines);
        switch (label.Label.textAlignment) {
            case TextAlignmentEnum.LeftCenter:
            case TextAlignmentEnum.CenterCenter:
            case TextAlignmentEnum.RightCenter:
                return fontHeight * (0.8 - lines / 2);
            case TextAlignmentEnum.LeftBottom:
            case TextAlignmentEnum.CenterBottom:
            case TextAlignmentEnum.RightBottom:
                return fontHeight - height;
            default:
                return fontHeight;
        }
    }

    /** Whether rect [left, right, top, bottom] (relative to staffLine) is clear of the dynamics, wedges and words placed on
     *  staffLine so far, except the given expression. */
    private clearOfExpressions(staffLine: StaffLine, rect: number[], except: AbstractGraphicalExpression): boolean {
        const [left, right, top, bottom] = rect;
        for (const expression of staffLine.AbstractExpressions) {
            if (expression === except) {
                continue;
            }
            let other: BoundingBox;
            if (expression instanceof GraphicalInstantaneousDynamicExpression) {
                other = expression.PositionAndShape;
            } else if (expression instanceof GraphicalContinuousDynamicExpression) {
                // a verbal dynamic's label is at (0, 0) in its box, a wedge's box spans its lines (see calcPsi())
                other = expression.IsVerbal || expression.Lines.length >= 2 ? expression.PositionAndShape : undefined;
            } else if (expression instanceof GraphicalUnknownExpression) {
                other = expression.Label?.PositionAndShape;
            }
            if (!other) {
                continue;
            }
            const otherLeft: number = other.RelativePosition.x + other.BorderMarginLeft;
            const otherRight: number = other.RelativePosition.x + other.BorderMarginRight;
            const otherTop: number = other.RelativePosition.y + other.BorderMarginTop;
            const otherBottom: number = other.RelativePosition.y + other.BorderMarginBottom;
            if (otherLeft < right && left < otherRight && otherTop < bottom && top < otherBottom) {
                return false;
            }
        }
        return true;
    }

    /**
     * Delete all Objects that must be recalculated.
     * If graphicalMusicSheet.reCalculate has been called, then this method will be called to reset or remove all flexible
     * graphical music symbols (e.g. Ornaments, Lyrics, Slurs) graphicalMusicSheet will have MusicPages, they will have MusicSystems etc...
     */
    protected clearRecreatedObjects(): void {
        // Clear StaffEntries with GraphicalTies
        for (let idx: number = 0, len: number = this.staffEntriesWithGraphicalTies.length; idx < len; ++idx) {
            const staffEntriesWithGraphicalTie: GraphicalStaffEntry = this.staffEntriesWithGraphicalTies[idx];
            staffEntriesWithGraphicalTie.GraphicalTies.length = 0;
        }
        this.staffEntriesWithGraphicalTies.length = 0;
        // Reset the tuplet number visibility decisions of calculateTupletNumbers() to the default:
        // makes sure all numbers come back when TupletNumberLimitConsecutiveRepetitions is
        // disabled between renders, as calculateTupletNumbers() then doesn't re-activate them.
        for (const instrument of this.graphicalMusicSheet.ParentMusicSheet.Instruments) {
            for (const voice of instrument.Voices) {
                for (const ve of voice.VoiceEntries) {
                    const tuplet: Tuplet = ve.Notes[0]?.NoteTuplet;
                    if (tuplet && !tuplet.RenderTupletNumber) {
                        tuplet.RenderTupletNumber = true;
                    }
                }
            }
        }
        // Put the chord symbols and lyrics back where they were before the first calculation: the layout reads their positions
        //   before it calculates them (see GraphicalChordSymbolContainer.resetPosition(), GraphicalLyricEntry.resetPosition()).
        for (const graphicalMeasures of this.graphicalMusicSheet.MeasureList) {
            for (const graphicalMeasure of graphicalMeasures.flatMap((measure: GraphicalMeasure): GraphicalMeasure[] =>
                measure?.StaffScaleAlternative ? [measure, measure.StaffScaleAlternative] : [measure])) {
                for (const graphicalStaffEntry of graphicalMeasure?.staffEntries ?? []) {
                    for (const graphicalChordContainer of graphicalStaffEntry.graphicalChordContainers) {
                        graphicalChordContainer.resetPosition();
                    }
                    for (const graphicalLyricEntry of graphicalStaffEntry.LyricsEntries) {
                        graphicalLyricEntry.resetPosition();
                    }
                }
            }
        }
        return;
    }

    /**
     * This method handles a [[StaffEntryLink]].
     * @param graphicalStaffEntry
     * @param staffEntryLinks
     */
    protected handleStaffEntryLink(graphicalStaffEntry: GraphicalStaffEntry,
                                   staffEntryLinks: StaffEntryLink[]): void {
        log.debug("handleStaffEntryLink not implemented");
    }

    /**
     * Store the newly computed [[Measure]]s in newly created [[MusicSystem]]s.
     */
    protected calculateMusicSystems(): void {
        if (!this.graphicalMusicSheet.MeasureList) {
            return;
        }

        const allMeasures: GraphicalMeasure[][] = this.graphicalMusicSheet.MeasureList;
        if (!allMeasures) {
            return;
        }
        if (this.rules.MinMeasureToDrawIndex > allMeasures.length - 1) {
            log.debug("minimum measure to draw index out of range. resetting min measure index to limit.");
            this.rules.MinMeasureToDrawIndex = allMeasures.length - 1;
        }

        // visible 2D-MeasureList
        const visibleMeasureList: GraphicalMeasure[][] = [];
        for (let idx: number = this.rules.MinMeasureToDrawIndex, len: number = allMeasures.length;
            idx < len && idx <= this.rules.MaxMeasureToDrawIndex; ++idx) {
            const graphicalMeasures: GraphicalMeasure[] = allMeasures[idx];
            const visiblegraphicalMeasures: GraphicalMeasure[] = [];
            for (let idx2: number = 0, len2: number = graphicalMeasures.length; idx2 < len2; ++idx2) {
                const graphicalMeasure: GraphicalMeasure = allMeasures[idx][idx2];

                if (graphicalMeasure?.isVisible()) {
                    visiblegraphicalMeasures.push(graphicalMeasure);

                    // (re-)color notes. Also without ColoringEnabled: color() makes hidden notes (print-object="no") transparent,
                    //   and puts the default colors back on notes colored in an earlier render (the Vexflow notes are reused).
                    //   Also the staff scale variant, which the system builder may choose.
                    for (const measure of [graphicalMeasure, graphicalMeasure.StaffScaleAlternative]) {
                        for (const staffEntry of measure?.staffEntries ?? []) {
                            for (const gve of staffEntry.graphicalVoiceEntries) {
                                gve.applyCustomNoteheads();
                                gve.color();
                            }
                        }
                    }
                }
            }
            visibleMeasureList.push(visiblegraphicalMeasures);
        }

        // find out how many StaffLine Instances we need
        let numberOfStaffLines: number = 0;

        for (let idx: number = 0, len: number = visibleMeasureList.length; idx < len; ++idx) {
            const gmlist: GraphicalMeasure[] = visibleMeasureList[idx];
            numberOfStaffLines = Math.max(gmlist.length, numberOfStaffLines);

            break;
        }
        if (numberOfStaffLines === 0) {
            return;
        }


        // build the MusicSystems (and StaffLines)
        const musicSystemBuilder: MusicSystemBuilder = new MusicSystemBuilder();
        musicSystemBuilder.initialize(this.graphicalMusicSheet, visibleMeasureList, numberOfStaffLines);
        this.musicSystems = musicSystemBuilder.buildMusicSystems();
        this.applyStaffScaleVariants();

        this.formatMeasures();

        // check for Measures with only WholeRestNotes and correct their X-Position (middle of Measure)
        // this.checkMeasuresForWholeRestNotes(); // this currently does nothing
        if (!this.leadSheet) {
            // calculate Beam Placement
            // this.calculateBeams(); // does nothing for now, because layoutBeams() is an empty method
            // possible Displacement of RestNotes
            this.optimizeRestPlacement();
            // possible Displacement of RestNotes
            this.calculateStaffEntryArticulationMarks();
            if (this.rules.RenderSlurs) { // technically we should separate slurs and ties, but shouldn't be relevant for now
                // calculate Ties
                this.calculateTieCurves();
            }
        }
        // calculate TupletsNumbers: which tuplets show their number. Before the skyline, which the geometric calculation
        //   measures from a draw of each measure, so that it has the numbers that are drawn, and not the ones that aren't
        //   (e.g. the repeated numbers of consecutive tuplets, see TupletNumberLimitConsecutiveRepetitions).
        this.calculateTupletNumbers();
        // calculate Sky- and BottomLine
        // will have reasonable values only between ObjectsBorders (eg StaffEntries)
        this.calculateSkyBottomLines();
        // Reserve space for multi-measure repeat counts before placing measure numbers.
        this.reserveSkylineForMeasureRepeats();
        // Reserve the room of the beams between staves, which aren't in the sky and bottom lines (drawn after all staves).
        this.reserveSkyBottomLinesForCrossStaffBeams();

        // calculate MeasureNumbers
        if (this.rules.RenderMeasureNumbers) {
            for (let idx: number = 0, len: number = this.musicSystems.length; idx < len; ++idx) {
                const musicSystem: MusicSystem = this.musicSystems[idx];
                this.calculateMeasureNumberPlacement(musicSystem);
            }
        }
        // also without RenderFingerings: removes the fingerings of the layout before
        this.calculateFingerings(); // if this is done after slurs, fingerings can be on top of slurs
        // calculate Slurs
        if (!this.leadSheet && this.rules.RenderSlurs) {
            this.calculateSlurs();
        }
        this.calculateGlissandi();
        //Calculate measure number skyline AFTER slurs
        if (this.rules.RenderMeasureNumbers) {
            for (let idx: number = 0, len: number = this.musicSystems.length; idx < len; ++idx) {
                const musicSystem: MusicSystem = this.musicSystems[idx];
                this.calculateMeasureNumberSkyline(musicSystem);
            }
        }
        // calculate StaffEntry Ornaments
        // (must come after Slurs)
        if (!this.leadSheet) {
            this.calculateOrnaments();
            // calculate all wavy lines (vibrato, trill marks), before the octave shifts: a trill sign and its wavy line go closer
            //   to the notes than an octave sign (Gould, Behind Bars, pp. 29 and 135), and than dynamics and text (pp. 135, 139)
            if (this.rules.RenderWavyLines) {
                this.calculateWavyLines();
            }
            // calculate all OctaveShifts
            this.calculateOctaveShifts(); // should be before chord symbols
        }
        // calculate StaffEntry ChordSymbols
        this.calculateChordSymbols();
        if (!this.leadSheet) {
            this.calculatedDashes.clear();
            // calculate all Instantaneous/Continuous Dynamics Expressions
            this.calculateDynamicExpressions();
            // Calculate the alignment of close dynamics, before the words are placed:
            //   it moves dynamics away from the staff, where words placed before could be.
            this.calculateExpressionAlignements();
            // the dashed lines after "cresc." and "dim.", now that these have their final position
            this.calculateDashedLinesAfterTexts();
            // calculate all Mood and Unknown Expression
            this.calculateMoodAndUnknownExpressions();
            this.calculateDashedLinesAfterTexts(); // the dashed lines after words
            if (this.rules.RenderPedals) {
                // calculate all Pedal Expressions
                this.calculatePedals();
            }
        }
        // calculate endings last, so they appear above measure numbers
        this.calculateRepetitionEndings();
        // calcualte all Tempo Expressions
        if (!this.leadSheet) {
            this.calculateTempoExpressions();
            this.calculateDashedLinesAfterTexts(); // the dashed lines after tempo words, e.g. "rit. - - - -"
            // calculate RepetitionInstructions (Dal Segno, Coda, etc), after the tempo texts: they are shifted above what's in
            //   their way (see VexFlowMusicSheetCalculator.placeWordRepetitionInSkyline()), e.g. a segno above Tempo I, but
            //   reserve no skyline space in their default position, so a tempo text placed after them overlapped them
            this.calculateWordRepetitionInstructions();
        }
        this.calculateRehearsalMarks();

        // calculate all LyricWords Positions
        this.calculateLyricsPosition();

        // update all StaffLine's Borders
        // create temporary Object, just to call the methods (in order to avoid declaring them static)
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const musicSystem: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
                const staffLine: StaffLine = musicSystem.StaffLines[idx3];
                this.updateStaffLineBorders(staffLine);
            }
        }

        // calculate Y-spacing -> MusicPages are created here
        musicSystemBuilder.calculateSystemYLayout();
        // calculate Comments for each Staffline
        this.calculateComments();
        // calculate marked Areas for Systems
        this.calculateMarkedAreas();

        // the following must be done after Y-spacing, when the MusicSystems's final Dimensions are set
        // set the final yPositions of Objects such as SystemLabels and SystemLinesContainers,
        // create all System Lines, Brackets and MeasureNumbers (for all systems and for all pages)
        for (let idx: number = 0, len: number = this.graphicalMusicSheet.MusicPages.length; idx < len; ++idx) {
            const graphicalMusicPage: GraphicalMusicPage = this.graphicalMusicSheet.MusicPages[idx];
            for (let idx2: number = 0, len2: number = graphicalMusicPage.MusicSystems.length; idx2 < len2; ++idx2) {
                const isFirstSystem: boolean = idx === 0 && idx2 === 0;
                const musicSystem: MusicSystem = graphicalMusicPage.MusicSystems[idx2];
                musicSystem.setMusicSystemLabelsYPosition();
                if (!this.leadSheet) {
                    musicSystem.setYPositionsToVerticalLineObjectsAndCreateLines(this.rules);
                    musicSystem.createSystemLeftLine(this.rules.SystemThinLineWidth, this.rules.SystemLabelsRightMargin, isFirstSystem);
                    musicSystem.createInstrumentBrackets(this.graphicalMusicSheet.ParentMusicSheet.Instruments, this.rules.StaffHeight);
                    musicSystem.createGroupBrackets(this.graphicalMusicSheet.ParentMusicSheet.InstrumentalGroups, this.rules.StaffHeight, 0);
                    musicSystem.alignBeginInstructions();
                } else if (musicSystem === musicSystem.Parent.MusicSystems[0]) {
                    musicSystem.createSystemLeftLine(this.rules.SystemThinLineWidth, this.rules.SystemLabelsRightMargin, isFirstSystem);
                }
                musicSystem.calculateBorders(this.rules);
            }
            // The page layout reserves room for this shift below the systems.
            const distance: number = musicSystemBuilder.pageTopBorder(graphicalMusicPage.MusicSystems[0]);
            for (let idx2: number = 0, len2: number = graphicalMusicPage.MusicSystems.length; idx2 < len2; ++idx2) {
                const musicSystem: MusicSystem = graphicalMusicPage.MusicSystems[idx2];
                // let newPosition: PointF2D = new PointF2D(musicSystem.PositionAndShape.RelativePosition.x,
                // musicSystem.PositionAndShape.RelativePosition.y - distance);
                musicSystem.PositionAndShape.RelativePosition =
                    new PointF2D(musicSystem.PositionAndShape.RelativePosition.x, musicSystem.PositionAndShape.RelativePosition.y - distance);
            }
            // add ActivitySymbolClickArea - currently unused, extends boundingbox of MusicSystem unnecessarily -> PageRightMargin 0 impossible
            // for (let idx2: number = 0, len2: number = graphicalMusicPage.MusicSystems.length; idx2 < len2; ++idx2) {
            //     const musicSystem: MusicSystem = graphicalMusicPage.MusicSystems[idx2];
            //     for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
            //         const staffLine: StaffLine = musicSystem.StaffLines[idx3];
            //         staffLine.addActivitySymbolClickArea();
            //     }
            // }

            // calculate TopBottom Borders for all elements recursively
            //   necessary for composer label (page labels) for high notes in first system
            graphicalMusicPage.PositionAndShape.calculateTopBottomBorders();
            // TODO how much performance does this cost? can we reduce the amount of calculations, e.g. only checking top?

            // calculate all Labels's Positions for the first Page
            if (graphicalMusicPage === this.graphicalMusicSheet.MusicPages[0]) {
                this.calculatePageLabels(graphicalMusicPage);
            }

            // calculate TopBottom Borders for all elements recursively
            //   Only the page's own borders, unless the bounding boxes below it changed since the call above: page labels only add
            //   and position labels on the page, except for a single horizontal staffline (calculatePageLabels() recalculates them).
            graphicalMusicPage.PositionAndShape.calculateTopBottomBorders(this.rules.RenderSingleHorizontalStaffline);
            // (the line above is where top bottom borders were originally calculated, only once)
        }
    }

    protected calculateMarkedAreas(): void {
        //log.debug("calculateMarkedAreas not implemented");
        return;
    }

    protected calculateComments(): void {
        //log.debug("calculateComments not implemented");
        return;
    }

    protected calculateChordSymbols(): void {
        for (const musicSystem of this.musicSystems) {
            for (const staffLine of musicSystem.StaffLines) {
                // the x positions first: the y-alignment (calculateAlignedChordSymbolsOffset()) reads the skyline where the chord symbols are
                for (let measureStafflineIndex: number = 0; measureStafflineIndex < staffLine.Measures.length; measureStafflineIndex++) {
                    this.calculateChordSymbolsXPositions(staffLine.Measures[measureStafflineIndex], measureStafflineIndex, musicSystem);
                }
                const skybottomcalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
                let minimumOffset: number = Number.MAX_SAFE_INTEGER; // only calculated if option set
                let maximumOffset: number = Number.MIN_SAFE_INTEGER;
                if (this.rules.ChordSymbolYAlignment && this.rules.ChordSymbolYAlignmentScope === "staffline") {
                    // get the max y position of all chord symbols in the staffline in advance
                    const alignmentScopedStaffEntries: GraphicalStaffEntry[] = [];
                    for (const measure of staffLine.Measures) {
                        alignmentScopedStaffEntries.push(...measure.staffEntries);
                    }
                    const { minOffset, maxOffset } = this.calculateAlignedChordSymbolsOffset(alignmentScopedStaffEntries, skybottomcalculator);
                    minimumOffset = minOffset;
                    maximumOffset = maxOffset;
                }
                for (let measureStafflineIndex: number = 0; measureStafflineIndex < staffLine.Measures.length; measureStafflineIndex++) {
                    const measure: GraphicalMeasure = staffLine.Measures[measureStafflineIndex];
                    if (this.rules.ChordSymbolYAlignment && this.rules.ChordSymbolYAlignmentScope === "measure") {
                        const { minOffset, maxOffset } = this.calculateAlignedChordSymbolsOffset(measure.staffEntries, skybottomcalculator);
                        minimumOffset = minOffset;
                        maximumOffset = maxOffset;
                    }
                    for (const staffEntry of measure.staffEntries) {
                        if (!staffEntry.graphicalChordContainers || staffEntry.graphicalChordContainers.length === 0) {
                            continue;
                        }
                        for (const graphicalChordContainer of staffEntry.graphicalChordContainers) {
                            const gps: BoundingBox = graphicalChordContainer.PositionAndShape;
                            const parentBbox: BoundingBox = gps.Parent; // usually the staffEntry (bbox), but sometimes measure (for whole measure rests)
                            const start: number = gps.BorderMarginLeft + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                            const end: number = gps.BorderMarginRight + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                            const placement: PlacementEnum = graphicalChordContainer.GetChordSymbolContainer.Placement;
                            if (placement === PlacementEnum.Below) {
                                if (!this.rules.ChordSymbolYAlignment || maximumOffset < 0) {
                                    maximumOffset = skybottomcalculator.getBottomLineMaxInRange(start, end);
                                }
                            } else if (placement === PlacementEnum.Above) {
                                if (!this.rules.ChordSymbolYAlignment || minimumOffset > 0) {
                                    //minimumOffset = this.calculateAlignedChordSymbolsOffset([staffEntry], skybottomcalculator);
                                    minimumOffset = skybottomcalculator.getSkyLineMinInRange(start, end); // same as above, less code executed
                                }
                            }
                            // even with y-aligned chord symbols (ChordSymbolYAlignment), don't overlap chord symbols
                            //   already placed in this range, e.g. the previous chord symbol in a too narrow measure (#1688).
                            //   (the aligned offsets don't include chord symbols placed after their calculation,
                            //   so a colliding chord symbol needs to be put above (below for placement below) the aligned position)
                            let chordMaximumOffset: number = maximumOffset;
                            let chordMinimumOffset: number = minimumOffset;
                            if (this.rules.ChordSymbolYAlignment) {
                                // check the collision only for the label without its margins (BorderLeft instead of BorderMarginLeft),
                                //   so that chord symbols whose (visible) labels don't collide stay on the aligned position
                                const collisionStart: number = gps.BorderLeft + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                                const collisionEnd: number = gps.BorderRight + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                                if (placement === PlacementEnum.Below) {
                                    chordMaximumOffset = Math.max(chordMaximumOffset,
                                                                  skybottomcalculator.getBottomLineMaxInRange(collisionStart, collisionEnd));
                                } else {
                                    chordMinimumOffset = Math.min(chordMinimumOffset,
                                                                  skybottomcalculator.getSkyLineMinInRange(collisionStart, collisionEnd));
                                }
                            }
                            // the same distance to what is under them for all chord symbols of the staff entry:
                            //   they are placed next to each other (VexFlowGraphicalSymbolFactory.createChordSymbols()), not stacked
                            let yShift: number = this.rules.ChordSymbolYOffset * staffLine.Scale;
                            yShift += 0.1 * staffLine.Scale; // above is a bit closer to the notes than below ones for some reason
                            if (placement !== PlacementEnum.Below) {
                                yShift *= -1;
                            }
                            const gLabel: GraphicalLabel = graphicalChordContainer.GraphicalLabel;
                            // the minimum distance to the staff (ChordSymbolMinimumBaselineAboveStaff/BelowStaff), e.g. over a whole rest:
                            //   place the chord symbol as if what is under it reached up (down) to where the label has its baseline at that distance.
                            //   MusicSheetDrawer.drawLabel() draws the text in a box 1.2 text heights high, the baseline 1 text height under its top.
                            //   With the default ChordSymbolTextAlignmentTop/Bottom, the label's position is the box bottom above the staff, its top below.
                            if (placement === PlacementEnum.Below) {
                                if (this.rules.ChordSymbolMinimumBaselineBelowStaff > 0) {
                                    const minimumLabelY: number = staffLine.StaffHeight + this.rules.ChordSymbolMinimumBaselineBelowStaff * staffLine.Scale -
                                        gLabel.Label.fontHeight;
                                    chordMaximumOffset = Math.max(chordMaximumOffset, minimumLabelY - yShift);
                                }
                            } else if (this.rules.ChordSymbolMinimumBaselineAboveStaff > 0) {
                                const minimumLabelY: number = -this.rules.ChordSymbolMinimumBaselineAboveStaff * staffLine.Scale +
                                    0.2 * gLabel.Label.fontHeight;
                                chordMinimumOffset = Math.min(chordMinimumOffset, minimumLabelY - yShift);
                            }
                            // update the sky (bottom) line up to the label where it is drawn, with its yShift (e.g. a larger ChordSymbolYOffset):
                            //   to the top (bottom) of its text, without its margin, like for fingerings. With the default ChordSymbolYOffset,
                            //   the yShift is as large as the margin, so that's where the offset plus BorderMarginTop (BorderMarginBottom) is,
                            //   to the last bit with yShift added to the border first (the y positions of the systems are rounded to pixels).
                            if (placement === PlacementEnum.Below) {
                                gLabel.PositionAndShape.RelativePosition.y = chordMaximumOffset + yShift;
                                gLabel.setLabelPositionAndShapeBorders();
                                gLabel.PositionAndShape.calculateBoundingBox();
                                skybottomcalculator.updateBottomLineInRange(start, end,
                                    chordMaximumOffset + (yShift + gLabel.PositionAndShape.BorderBottom) +
                                    this.rules.ChordSymbolBottomMargin * staffLine.Scale); // TODO somehow off without margin for I numeral
                            } else {
                                gLabel.PositionAndShape.RelativePosition.y = chordMinimumOffset + yShift;
                                gLabel.setLabelPositionAndShapeBorders();
                                gLabel.PositionAndShape.calculateBoundingBox();
                                skybottomcalculator.updateSkyLineInRange(start, end, chordMinimumOffset + (yShift + gLabel.PositionAndShape.BorderTop));
                            }
                        }
                    }
                }
            }
        }
    }

    /**
     * Sets the x positions of the chord symbols of a measure (relative to their parent bounding boxes), before their y positions:
     * a chord symbol not over a note goes from its staff entry (which has no x position without notes) to the measure,
     * at an x proportional to its timestamp in the measure, and a chord symbol over a whole measure rest after the begin instructions.
     * @param measure The measure whose chord symbols to position.
     * @param measureStafflineIndex The index of the measure in its staffline, to find the measures of the other staves in musicSystem.
     * @param musicSystem The system of the measure: chord symbols without a staff entry x position take the x position
     *   of a staff entry with the same timestamp in the other staves.
     */
    protected calculateChordSymbolsXPositions(measure: GraphicalMeasure, measureStafflineIndex: number, musicSystem: MusicSystem): void {
        let previousChordContainer: GraphicalChordSymbolContainer;
        for (const staffEntry of measure.staffEntries) {
            if (!staffEntry.graphicalChordContainers || staffEntry.graphicalChordContainers.length === 0) {
                continue;
            }
            for (const graphicalChordContainer of staffEntry.graphicalChordContainers) {
                // check for chord not over a note
                if (staffEntry.graphicalVoiceEntries.length === 0 && staffEntry.relInMeasureTimestamp.RealValue > 0) {
                    // re-position (second chord symbol on whole measure rest)
                    let firstNoteStartX: number = 0;
                    if (measure.staffEntries[0].relInMeasureTimestamp.RealValue === 0) {
                        firstNoteStartX = measure.staffEntries[0].PositionAndShape.RelativePosition.x;
                        if (measure.MeasureNumber === 1) {
                            firstNoteStartX += this.rules.ChordSymbolWholeMeasureRestXOffsetMeasure1;
                            // shift second chord same way as first chord
                        }
                    }
                    const measureEndX: number = measure.PositionAndShape.Size.width - measure.endInstructionsWidth;
                    const proportionInMeasure: number = staffEntry.relInMeasureTimestamp.RealValue / measure.parentSourceMeasure.Duration.RealValue;
                    let newStartX: number = firstNoteStartX + (measureEndX - firstNoteStartX) * proportionInMeasure +
                        graphicalChordContainer.PositionAndShape.BorderMarginLeft; // negative -> shift a bit left to where it starts visually
                    if (previousChordContainer) {
                        // prevent overlap to previous chord symbol
                        newStartX = Math.max(newStartX, previousChordContainer.PositionAndShape.RelativePosition.x +
                            previousChordContainer.GraphicalLabel.PositionAndShape.Size.width +
                            this.rules.ChordSymbolXSpacing * measure.getStaffScale(this.rules));
                    }
                    graphicalChordContainer.PositionAndShape.RelativePosition.x = newStartX;
                    graphicalChordContainer.PositionAndShape.Parent = measure.staffEntries[0].PositionAndShape.Parent;
                    // TODO it would be more clean to set the staffEntry relative position instead of the container's,
                    //   so that the staff entry also gets a valid position (and not relative 0),
                    //   but this is tricky with elongationFactor, skyline etc, would need some adjustments
                    // // graphicalChordContainer.PositionAndShape.Parent = measure.staffEntries[0].PositionAndShape.Parent; // not here
                    // //   don't switch parent from StaffEntry if setting staffEntry.x
                    // staffEntry.PositionAndShape.RelativePosition.x = newStartX;
                    // staffEntry.PositionAndShape.calculateAbsolutePosition();
                }
                const gps: BoundingBox = graphicalChordContainer.PositionAndShape;
                const parentBbox: BoundingBox = gps.Parent; // usually the staffEntry (bbox), but sometimes measure (for whole measure rests)
                if (parentBbox.DataObject instanceof GraphicalMeasure) {
                    if (staffEntry.relInMeasureTimestamp.RealValue === 0) {
                        gps.RelativePosition.x = Math.max(measure.beginInstructionsWidth, gps.RelativePosition.x);
                        // beginInstructionsWidth wasn't set correctly before this
                        if (measure.MeasureNumber === 1 && gps.RelativePosition.x > 3) {
                            gps.RelativePosition.x += this.rules.ChordSymbolWholeMeasureRestXOffsetMeasure1;
                        }
                    }
                }
                // check if there already exists a vertical staffentry with the same relative timestamp,
                //   use its relativePosition (= x-align chord symbols to vertical staffentries in other measures)
                if (staffEntry.PositionAndShape.RelativePosition.x === 0) {
                    const verticalMeasures: GraphicalMeasure[] = musicSystem.GraphicalMeasures[measureStafflineIndex];
                    for (const verticalMeasure of verticalMeasures) {
                        let positionFound: boolean = false;
                        for (const verticalSe of verticalMeasure.staffEntries) {
                            if (verticalSe.relInMeasureTimestamp === staffEntry.relInMeasureTimestamp &&
                                verticalSe.PositionAndShape.RelativePosition.x !== 0) {
                                gps.RelativePosition.x = verticalSe.PositionAndShape.RelativePosition.x;
                                positionFound = true;
                                break;
                            }
                        }
                        if (positionFound) {
                            break;
                        }
                    }
                }
                previousChordContainer = graphicalChordContainer;
            }
        }
    }

    /**
     * Returns the highest (minimum) skyline and lowest (maximum) bottom line value under the chord symbols of the given staff entries,
     * where they are drawn (see calculateChordSymbolsXPositions(), called before), to place them at one y position.
     * @param staffEntries The staff entries whose chord symbols to align, e.g. of a staffline or measure (ChordSymbolYAlignmentScope).
     * @param sbc The sky and bottom line calculator of the staffline of the staff entries.
     * @returns The minimum skyline value under chord symbols placed above, and the maximum bottom line value under chord symbols
     *   placed below (Number.MAX_SAFE_INTEGER and Number.MIN_SAFE_INTEGER if there are none).
     */
    protected calculateAlignedChordSymbolsOffset(staffEntries: GraphicalStaffEntry[], sbc: SkyBottomLineCalculator):
        {minOffset: number, maxOffset: number}
    {
        let minOffset: number = Number.MAX_SAFE_INTEGER;
        let maxOffset: number = Number.MIN_SAFE_INTEGER;
        for (const staffEntry of staffEntries) {
            for (const graphicalChordContainer of staffEntry.graphicalChordContainers) {
                const gps: BoundingBox = graphicalChordContainer.PositionAndShape;
                const parentBbox: BoundingBox = gps.Parent; // usually the staffEntry (bbox), but sometimes measure (for whole measure rests)
                const start: number = gps.BorderMarginLeft + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                const end: number = gps.BorderMarginRight + parentBbox.AbsolutePosition.x + gps.RelativePosition.x;
                const placement: PlacementEnum = graphicalChordContainer.GetChordSymbolContainer.Placement;
                if (placement === PlacementEnum.Above) {
                    minOffset = Math.min(minOffset, sbc.getSkyLineMinInRange(start, end));
                } else if (placement === PlacementEnum.Below) {
                    maxOffset = Math.max(maxOffset, sbc.getBottomLineMaxInRange(start, end));
                }
            }
        }
        return {minOffset, maxOffset};
    }

    /**
     * Do layout on staff measures which only consist of a full rest.
     * @param rest
     * @param gse
     * @param measure
     */
    protected layoutMeasureWithWholeRest(rest: GraphicalNote, gse: GraphicalStaffEntry,
                                         measure: GraphicalMeasure): void {
        return;
    }

    protected layoutBeams(staffEntry: GraphicalStaffEntry): void {
        return;
    }

    protected layoutArticulationMarks(articulations: Articulation[], voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry): void {
        return;
    }

    protected layoutOrnament(ornaments: OrnamentContainer, voiceEntry: VoiceEntry,
                             graphicalStaffEntry: GraphicalStaffEntry): void {
        return;
    }

    protected calculateRestNotePlacementWithinGraphicalBeam(graphicalStaffEntry: GraphicalStaffEntry,
                                                            restNote: GraphicalNote,
                                                            previousNote: GraphicalNote,
                                                            nextStaffEntry: GraphicalStaffEntry,
                                                            nextNote: GraphicalNote): void {
        return;
    }

    protected calculateTupletNumbers(): void {
        if (!this.rules.TupletNumberLimitConsecutiveRepetitions) {
            return;
        }
        let currentTupletNumber: number = -1;
        let currentTypeLength: Fraction = undefined;
        let consecutiveTupletCount: number = 0;
        let currentTuplet: Tuplet = undefined;
        let skipTuplet: Tuplet = undefined; // if set, ignore (further) handling of this tuplet
        const disabledPerVoice: object = {};
        for (const instrument of this.graphicalMusicSheet.ParentMusicSheet.Instruments) {
            for (const voice of instrument.Voices) {
                consecutiveTupletCount = 0; // reset for next voice
                disabledPerVoice[voice.VoiceId] = {};
                for (const ve of voice.VoiceEntries) {
                    if (ve.Notes.length > 0) {
                        const firstNote: Note = ve.Notes[0];
                        if (!firstNote.NoteTuplet ||
                            firstNote.NoteTuplet.shouldBeBracketed(
                                this.rules.TupletsBracketedUseXMLValue,
                                this.rules.TupletsBracketed,
                                this.rules.TripletsBracketed
                            )
                        ) {
                            // don't disable tuplet numbers under these conditions, reset consecutive tuplet count
                            currentTupletNumber = -1;
                            consecutiveTupletCount = 0;
                            currentTuplet = undefined;
                            currentTypeLength = undefined;
                            continue;
                        }
                        if (firstNote.NoteTuplet === skipTuplet) {
                            continue;
                        }
                        let typeLength: Fraction = firstNote.TypeLength;
                        if (!typeLength) {
                            // shouldn't happen, now that rest notes have TypeLength set too, see VoiceGenerator.addRestNote(), addSingleNote()
                            //   see test_tuplets_starting_with_rests_layout.mxl (first measure bass)
                            log.warn("note missing TypeLength");
                            typeLength = firstNote.NoteTuplet.Fractions[0];
                        }
                        if (firstNote.NoteTuplet !== currentTuplet) {
                            if (disabledPerVoice[voice.VoiceId][firstNote.NoteTuplet.TupletLabelNumber]) {
                                if (disabledPerVoice[voice.VoiceId][firstNote.NoteTuplet.TupletLabelNumber][typeLength.RealValue]) {
                                    firstNote.NoteTuplet.RenderTupletNumber = false;
                                    skipTuplet = firstNote.NoteTuplet;
                                    continue;
                                }
                            }
                        }
                        if (firstNote.NoteTuplet.TupletLabelNumber !== currentTupletNumber ||
                            !typeLength.Equals(currentTypeLength) ||
                            firstNote.NoteTuplet.Bracket) {
                            currentTupletNumber = firstNote.NoteTuplet.TupletLabelNumber;
                            currentTypeLength = typeLength;
                            consecutiveTupletCount = 0;
                        }
                        currentTuplet = firstNote.NoteTuplet;
                        consecutiveTupletCount++;
                        if (consecutiveTupletCount <= this.rules.TupletNumberMaxConsecutiveRepetitions) {
                            firstNote.NoteTuplet.RenderTupletNumber = true; // need to re-activate after re-render when it was set to false
                        }
                        if (consecutiveTupletCount > this.rules.TupletNumberMaxConsecutiveRepetitions) {
                            firstNote.NoteTuplet.RenderTupletNumber = false;
                            if (this.rules.TupletNumberAlwaysDisableAfterFirstMax) {
                                if (!disabledPerVoice[voice.VoiceId][currentTupletNumber]) {
                                    disabledPerVoice[voice.VoiceId][currentTupletNumber] = {};
                                }
                                disabledPerVoice[voice.VoiceId][currentTupletNumber][typeLength.RealValue] = true;
                            }
                        }
                        skipTuplet = currentTuplet;
                    }
                }
            }
        }
        return;
    }

    protected calculateSlurs(): void {
        return;
    }

    protected calculateGlissandi(): void {
        return;
    }

    protected calculateDynamicExpressionsForMultiExpression(multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
        return;
    }

    /** Calculates a wedge that starts before the drawing range and ends in it or after it, see calculateWedgesStartingBeforeDrawingRange(). */
    protected calculateWedgeStartingBeforeDrawingRange(wedge: ContinuousDynamicExpression, firstMeasureIndex: number, staffIndex: number): void {
        return;
    }


    /**
     * This method calculates the RelativePosition of a single verbal GraphicalContinuousDynamic.
     * @param graphicalContinuousDynamic Graphical continous dynamic to be calculated
     * @param startPosInStaffline Starting point in staff line
     */
    protected calculateGraphicalVerbalContinuousDynamic(graphicalContinuousDynamic: GraphicalContinuousDynamicExpression,
                                                        startPosInStaffline: PointF2D): void {
        // if ContinuousDynamicExpression is given from words
        // The label is at (0, 0) in the expression's box (see VexFlowContinuousDynamicExpression), so the box is positioned,
        //   like the box of an instantaneous dynamic: the alignment of close dynamics compares and moves the boxes.
        const box: BoundingBox = graphicalContinuousDynamic.PositionAndShape;
        const left: number = startPosInStaffline.x + box.BorderMarginLeft;
        let right: number = startPosInStaffline.x + box.BorderMarginRight;
        // placement always below the currentStaffLine, with the exception of Voice Instrument (-> above)
        const placement: PlacementEnum = graphicalContinuousDynamic.ContinuousDynamic.Placement;
        const staffLine: StaffLine = graphicalContinuousDynamic.ParentStaffLine;
        const dashes: Dashes = graphicalContinuousDynamic.ContinuousDynamic.Dashes;
        if (dashes) {
            // "cresc. - - - -": the text is placed clear of what is along its dashed line too, which is drawn level with it
            right = Math.max(right, this.getDashesEndXInStaffLine(dashes, staffLine) ?? right);
        }
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;

        let drawingHeight: number;
        if (placement === PlacementEnum.Below) {
            drawingHeight = skyBottomLineCalculator.getBottomLineMaxForLabel(left, right);    // Bottom line
            box.RelativePosition = new PointF2D(startPosInStaffline.x, drawingHeight - box.BorderMarginTop);
        } else {
            drawingHeight = skyBottomLineCalculator.getSkyLineMinForLabel(left, right);
            box.RelativePosition = new PointF2D(startPosInStaffline.x, drawingHeight - box.BorderMarginBottom);
        }
        // so that the dynamics placed after it don't overlap it (instantaneous dynamics and wedges update it when placed too)
        graphicalContinuousDynamic.updateSkyBottomLine();
    }

   /**
    * This method calculates the RelativePosition of a single GraphicalContinuousDynamic.
    * @param graphicalContinuousDynamic Graphical continous dynamic to be calculated
    * @param startPosInStaffline Starting point in staff line
    */
    public calculateGraphicalContinuousDynamic(graphicalContinuousDynamic: GraphicalContinuousDynamicExpression, startPosInStaffline: PointF2D): void {
        const isSoftAccent: boolean = graphicalContinuousDynamic.IsSoftAccent;
        const staffIndex: number = graphicalContinuousDynamic.ParentStaffLine.ParentStaff.idInMusicSheet;
        // TODO: Previously the staffIndex was passed down. BUT you can (and this function actually does this) get it from
        // the musicSystem OR from the ParentStaffLine. Is this the same index?
        // const staffIndex: number = musicSystem.StaffLines.indexOf(staffLine);

        // We know we have an end measure because otherwise we won't be called
        let endMeasure: GraphicalMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(
            graphicalContinuousDynamic.ContinuousDynamic.EndMultiExpression.SourceMeasureParent, staffIndex);
        if (!endMeasure) {
            log.warn("MusicSheetCalculator.calculateGraphicalContinuousDynamic: No endMeasure found");
            return;
        }
        // The range of measures to draw (EngravingRules.MinMeasureToDrawIndex and MaxMeasureToDrawIndex, e.g. drawFromMeasureNumber
        //   and drawUpToMeasureNumber, or the layout of a batch of OpenSheetMusicDisplay.renderNext()) can cut off the wedge's start
        //   or end. Then it is drawn like a wedge going on before or after a system break: from the start of the first measure drawn
        //   (see calculateWedgesStartingBeforeDrawingRange()) or to the end of the last one, like a cut-off octave shift (see
        //   VexFlowMusicSheetCalculator.calculateSingleOctaveShift()). The measure indices tell whether it is cut off: a measure that
        //   isn't drawn can still have the ParentStaffLine of an earlier layout of more measures.
        const startIsClipped: boolean =
            graphicalContinuousDynamic.ContinuousDynamic.StartMultiExpression.SourceMeasureParent.measureListIndex < this.rules.MinMeasureToDrawIndex;
        const endIsClipped: boolean = endMeasure.parentSourceMeasure.measureListIndex > this.rules.MaxMeasureToDrawIndex;
        if (endIsClipped) {
            endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true); // the last measure drawn
        }

        graphicalContinuousDynamic.EndMeasure = endMeasure;
        const staffLine: StaffLine = graphicalContinuousDynamic.ParentStaffLine;
        const endStaffLine: StaffLine = endMeasure.ParentStaffLine;

        // check if Expression spreads over the same StaffLine or not
        const sameStaffLine: boolean = endStaffLine && staffLine === endStaffLine;

        let isPartOfMultiStaffInstrument: boolean = false;
        if (endStaffLine) { // unfortunately we can't do something like (endStaffLine?.check() || staffLine?.check()) in this typescript version
            isPartOfMultiStaffInstrument = endStaffLine?.isPartOfMultiStaffInstrument();
        } else if (staffLine) {
            isPartOfMultiStaffInstrument = staffLine?.isPartOfMultiStaffInstrument();
        }

        const endAbsoluteTimestamp: Fraction = Fraction.createFromFraction(graphicalContinuousDynamic.ContinuousDynamic.EndMultiExpression.AbsoluteTimestamp);
        const wedgePadding: number = this.rules.SoftAccentWedgePadding * staffLine.Scale;
        const sizeFactor: number = this.rules.SoftAccentSizeFactor;
        let staffEntryWidth: number = 0; // of the staff entry at the end, for a soft accent
        let endPosInStaffLine: PointF2D;
        if (endIsClipped) {
            // it goes on after the last measure drawn: to the end of that measure, which ends its staffline
            endPosInStaffLine = new PointF2D(endStaffLine.PositionAndShape.Size.width, 0);
        } else {
            const container: VerticalGraphicalStaffEntryContainer = this.graphicalMusicSheet.GetVerticalContainerFromTimestamp(endAbsoluteTimestamp);
            const parentMeasure: GraphicalMeasure = container.getFirstNonNullStaffEntry().parentMeasure;
            const endOfMeasure: number = parentMeasure.PositionAndShape.AbsolutePosition.x + parentMeasure.PositionAndShape.BorderRight;
            let maxNoteLength: Fraction = new Fraction(0, 0, 0);
            for (const staffEntry of container.StaffEntries) {
                if (staffEntry?.sourceStaffEntry.ParentStaff !== staffLine.ParentStaff) {
                    // note: null check handles rare cases of undefined staffEntries, e.g. in test_wedge_cresc_dim_simultaneous_quartet.musicxml
                    continue;
                    // don't let notes in other staffs (not the wedge's staff) affect the wedge length (see #1477)
                }
                const currentMaxLength: Fraction = staffEntry?.sourceStaffEntry?.calculateMaxNoteLength(false);
                if ( currentMaxLength?.gt(maxNoteLength) ) {
                    maxNoteLength = currentMaxLength;
                }
            }
            const useStaffEntryBorderLeft: boolean = !isSoftAccent &&
                graphicalContinuousDynamic.ContinuousDynamic.DynamicType === ContDynamicEnum.diminuendo;
            endPosInStaffLine = this.getRelativePositionInStaffLineFromTimestamp(
                endAbsoluteTimestamp, staffIndex, endStaffLine, isPartOfMultiStaffInstrument, 0,
                useStaffEntryBorderLeft);

            const beginOfNextNote: Fraction = Fraction.plus(endAbsoluteTimestamp, maxNoteLength);
            const placementFraction: Fraction = beginOfNextNote.clone();
            const endOffsetFraction: Fraction = graphicalContinuousDynamic.ContinuousDynamic.EndMultiExpression.EndOffsetFraction;
            if (endOffsetFraction && this.rules.UseEndOffsetForExpressions) {
                placementFraction.Add(graphicalContinuousDynamic.ContinuousDynamic.EndMultiExpression.EndOffsetFraction);
            }
            // TODO for the last note of the piece (wedge ending after last note), this timestamp is incorrect, being after the last note
            //   but there's a workaround in getRelativePositionInStaffLineFromTimestamp() via the variable endAfterRightStaffEntry
            const nextNotePosInStaffLine: PointF2D = this.getRelativePositionInStaffLineFromTimestamp(
                placementFraction, staffIndex, endStaffLine, isPartOfMultiStaffInstrument, 0,
                graphicalContinuousDynamic.ContinuousDynamic.DynamicType === ContDynamicEnum.diminuendo);
            staffEntryWidth = container.getFirstNonNullStaffEntry().PositionAndShape.Size.width; // staff entry widths for whole notes is too long
            //const standardWidth: number = 2;

            //If the next note position is not on the next staffline
            //extend close to the next note
            if (isSoftAccent) {
                //startPosInStaffline.x -= 1;
                startPosInStaffline.x -= staffEntryWidth / 2 * sizeFactor + wedgePadding;
                endPosInStaffLine.x = startPosInStaffline.x + staffEntryWidth / 2 * sizeFactor;
            } else if (nextNotePosInStaffLine.x > endPosInStaffLine.x && nextNotePosInStaffLine.x < endOfMeasure) {
                endPosInStaffLine.x += (nextNotePosInStaffLine.x - endPosInStaffLine.x) / this.rules.WedgeEndDistanceBetweenTimestampsFactor;
            } else { //Otherwise extend to the end of the measure
                endPosInStaffLine.x = endOfMeasure - staffLine.ScaledWedgeHorizontalMargin;
            }
        }

        const startCollideBox: BoundingBox =
            this.dynamicExpressionMap.get(graphicalContinuousDynamic.ContinuousDynamic.StartMultiExpression.AbsoluteTimestamp.RealValue);
        if (startCollideBox && !startIsClipped) { // (a cut-off start's dynamic isn't drawn)
            if ((startCollideBox.DataObject as any).ParentStaffLine === staffLine) {
                // TODO the dynamicExpressionMap doesn't distinguish between staffLines, so we may react to a different staffline otherwise
                //   so the more fundamental solution would be to fix dynamicExpressionMap mapping across stafflines.
                startPosInStaffline.x = startCollideBox.RelativePosition.x + staffLine.ScaledWedgeHorizontalMargin;
                startPosInStaffline.x += startCollideBox.BorderMarginRight;
            }
        }
        //currentMusicSystem and currentStaffLine
        const musicSystem: MusicSystem = staffLine.ParentMusicSystem;
        const currentStaffLineIndex: number = musicSystem.StaffLines.indexOf(staffLine);
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
        // let expressionIndex: number;

        // placement always below the currentStaffLine, with the exception of Voice Instrument (-> above)
        const placement: PlacementEnum = graphicalContinuousDynamic.ContinuousDynamic.Placement;

        // if ContinuousDynamicExpression is given from wedge
        let endGraphicalContinuousDynamic: GraphicalContinuousDynamicExpression = undefined;

        // last length check (not for a part of a wedge that the measures drawn cut off, like the parts at a system break)
        if (sameStaffLine && !startIsClipped && !endIsClipped &&
            endPosInStaffLine.x - startPosInStaffline.x < this.rules.WedgeMinLength * staffLine.Scale && !isSoftAccent) {
            endPosInStaffLine.x = startPosInStaffline.x + this.rules.WedgeMinLength * staffLine.Scale;
        }

        // First staff wedge always starts at the given position and the last and inbetween wedges always start at the begin of measure
        //   TODO: rename upper / lower to first / last, now that we can have inbetween wedges, though this creates a huge diff, and this should be clear now.
        let lowerStartX: number = this.getWedgeStartAfterSystemBreak(endStaffLine);
        let upperStartX: number = startPosInStaffline.x;
        if (startIsClipped) {
            upperStartX = this.getWedgeStartAfterSystemBreak(staffLine);
        }
        let upperEndX: number = 0;
        let lowerEndX: number = 0;

        /** Wedges between first and last staffline, in case we span more than 2 stafflines. */
        const inbetweenWedges: GraphicalContinuousDynamicExpression[] = [];
        if (!sameStaffLine) {
            // add wedge in all stafflines between (including) start and end measure
            upperEndX = staffLine.PositionAndShape.Size.width;
            lowerEndX = endPosInStaffLine.x;

            // get all stafflines between start measure and end measure, and add wedges for them.
            //   This would be less lines of code if there was already a list of stafflines for the sheet.
            //   (The last staffline drawn gets an inbetween wedge when the wedge goes on after it.)
            const stafflinesCovered: StaffLine[] = endIsClipped ? [staffLine] : [staffLine, endStaffLine]; // start and end staffline already get a wedge
            const startMeasure: GraphicalMeasure = graphicalContinuousDynamic.StartMeasure;
            let nextMeasure: GraphicalMeasure = startMeasure;
            let iterations: number = 0; // safety measure against infinite loop
            let sourceMeasureIndex: number = startMeasure.parentSourceMeasure.measureListIndex;
            while (nextMeasure !== endMeasure && iterations < 1000) {
                const nextSourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[sourceMeasureIndex];
                const potentialNextMeasure: GraphicalMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(
                    nextSourceMeasure, staffIndex
                );
                if (potentialNextMeasure) {
                    nextMeasure = potentialNextMeasure;
                    const nextStaffline: StaffLine = nextMeasure.ParentStaffLine;
                    if (!stafflinesCovered.includes(nextStaffline)) {
                        stafflinesCovered.push(nextStaffline);
                        const newWedge: GraphicalContinuousDynamicExpression =
                            new GraphicalContinuousDynamicExpression(
                                graphicalContinuousDynamic.ContinuousDynamic,
                                nextStaffline,
                                nextStaffline.Measures[0].parentSourceMeasure
                            );
                        newWedge.IsSplittedPart = true;
                        inbetweenWedges.push(newWedge);
                    }
                }
                sourceMeasureIndex++;
                iterations++;
            }

            // last wedge at endMeasure
            if (!endIsClipped) {
                endGraphicalContinuousDynamic = new GraphicalContinuousDynamicExpression(
                    graphicalContinuousDynamic.ContinuousDynamic, endStaffLine, endMeasure.parentSourceMeasure);
                endGraphicalContinuousDynamic.IsSplittedPart = true;
            }
            graphicalContinuousDynamic.IsSplittedPart = true;
        } else {
            upperEndX = endPosInStaffLine.x;
            graphicalContinuousDynamic.IsSplittedPart = startIsClipped || endIsClipped;
        }
        if (isSoftAccent) {
            // secondGraphicalContinuousDynamic = new GraphicalContinuousDynamicExpression(
            //     graphicalContinuousDynamic.ContinuousDynamic,
            //     graphicalContinuousDynamic.ParentStaffLine,
            //     graphicalContinuousDynamic.StartMeasure.parentSourceMeasure
            // );
            // secondGraphicalContinuousDynamic.StartIsEnd = true;
            // doesn't work well with secondGraphicalDynamic, positions/rendering messed up
            lowerStartX = endPosInStaffLine.x + wedgePadding;
            lowerEndX = lowerStartX + staffEntryWidth / 2 * sizeFactor;
        }

        const wedgeOpeningLength: number = staffLine.ScaledWedgeOpeningLength;
        const wedgeVerticalMargin: number = staffLine.ScaledWedgeVerticalMargin;
        // the Height of the Expression's placement
        let idealY: number = 0;
        let endIdealY: number = 0;
        // the ideal y of a part on its own staffline, before its opening and sky/bottom line are added
        let splitPlacementY: (line: StaffLine) => number = (): number => 0;

        if (placement === PlacementEnum.Below) {
            // can be a single Staff Instrument or an Instrument with 2 Staves
            let nextStaffLineIndex: number = 0;
            if (currentStaffLineIndex < musicSystem.StaffLines.length - 1) {
                nextStaffLineIndex = currentStaffLineIndex + 1;
            }

            // check, maybe currentStaffLine is the last of the MusicSystem (and it has a ContinuousDynamicExpression with placement below)
            if (nextStaffLineIndex > currentStaffLineIndex) {
                // currentStaffLine isn't the last of the MusicSystem
                // ideal Height is exactly between the staffline and the next one in its own system
                splitPlacementY = (line: StaffLine): number => {
                    const lines: StaffLine[] = line.ParentMusicSystem.StaffLines;
                    const nextStaffLine: StaffLine = lines[lines.indexOf(line) + 1];
                    const distanceBetweenStaffLines: number = nextStaffLine.PositionAndShape.RelativePosition.y -
                        line.PositionAndShape.RelativePosition.y -
                        line.RulesStaffHeight;
                    return line.RulesStaffHeight + distanceBetweenStaffLines / 2;
                };
            } else {
                // currentStaffLine is the MusicSystem's last
                splitPlacementY = (line: StaffLine): number => this.rules.WedgePlacementBelowY * line.Scale;
            }
            idealY = splitPlacementY(staffLine);

            // must consider the upperWedge starting/ending tip for the comparison with the BottomLine
            idealY -= wedgeOpeningLength / 2;
            if (!sameStaffLine) {
                // Set the value for the splitted y position to the ideal position before we check and modify it with
                // the skybottom calculator detection
                endIdealY = splitPlacementY(endStaffLine) - endStaffLine.ScaledWedgeOpeningLength / 2;
            }
            // must check BottomLine for possible collisions within the Length of the Expression
            // find the corresponding max value for the given Length
            let maxBottomLineValueForExpressionLength: number = skyBottomLineCalculator.getBottomLineMaxInRange(upperStartX, upperEndX);

            // if collisions, then set the Height accordingly
            if (maxBottomLineValueForExpressionLength > idealY) {
                idealY = maxBottomLineValueForExpressionLength;
            }

            // special case - wedge must be drawn within the boundaries of a crossedBeam
            const withinCrossedBeam: boolean = false;

            if (currentStaffLineIndex < musicSystem.StaffLines.length - 1) {
                // find GraphicalStaffEntries closest to wedge's xPositions
                const closestToEndStaffEntry: GraphicalStaffEntry = staffLine.findClosestStaffEntry(upperEndX);
                const closestToStartStaffEntry: GraphicalStaffEntry = staffLine.findClosestStaffEntry(upperStartX);

                if (closestToStartStaffEntry && closestToEndStaffEntry) {
                    // must check both StaffLines
                    const startVerticalContainer: VerticalGraphicalStaffEntryContainer = closestToStartStaffEntry.parentVerticalContainer;
                    // const endVerticalContainer: VerticalGraphicalStaffEntryContainer = closestToEndStaffEntry.parentVerticalContainer;
                    if (startVerticalContainer) {
                        // TODO: Needs to be implemented?
                        // withinCrossedBeam = areStaffEntriesWithinCrossedBeam(startVerticalContainer,
                        // endVerticalContainer, currentStaffLineIndex, nextStaffLineIndex);
                    }

                    if (withinCrossedBeam) {
                        const nextStaffLine: StaffLine = musicSystem.StaffLines[nextStaffLineIndex];
                        const nextStaffLineMinSkyLineValue: number = nextStaffLine.SkyBottomLineCalculator.getSkyLineMinInRange(upperStartX, upperEndX);
                        const distanceBetweenStaffLines: number = nextStaffLine.PositionAndShape.RelativePosition.y -
                            staffLine.PositionAndShape.RelativePosition.y;
                        const relativeSkyLineHeight: number = distanceBetweenStaffLines + nextStaffLineMinSkyLineValue;

                        if (relativeSkyLineHeight - wedgeOpeningLength > staffLine.RulesStaffHeight) {
                            idealY = relativeSkyLineHeight - wedgeVerticalMargin;
                        } else {
                            idealY = staffLine.RulesStaffHeight + wedgeOpeningLength;
                        }

                        graphicalContinuousDynamic.NotToBeRemoved = true;
                    }
                }
            }

            // do the same in case of a Wedge ending at another StaffLine
            if (!sameStaffLine) {
                maxBottomLineValueForExpressionLength = endStaffLine.SkyBottomLineCalculator.getBottomLineMaxInRange(lowerStartX, lowerEndX);

                if (maxBottomLineValueForExpressionLength > endIdealY) {
                    endIdealY = maxBottomLineValueForExpressionLength;
                }

                endIdealY += endStaffLine.ScaledWedgeOpeningLength / 2;
                endIdealY += endStaffLine.ScaledWedgeVerticalMargin;
            }

            if (!withinCrossedBeam) {
                idealY += wedgeOpeningLength / 2;
                idealY += wedgeVerticalMargin;
            }

        } else if (placement === PlacementEnum.Above) {
            // single Staff Instrument (eg Voice)
            if (staffLine.ParentStaff.ParentInstrument.Staves.length === 1) {
                // single Staff Voice Instrument
                splitPlacementY = (line: StaffLine): number => this.rules.WedgePlacementAboveY * line.Scale;
            } else {
                // Staff = not the first Staff of a 2-staved Instrument
                // ideal Height is exactly between the staffline and the previous one in its own system
                splitPlacementY = (line: StaffLine): number => {
                    const lines: StaffLine[] = line.ParentMusicSystem.StaffLines;
                    const previousStaffLine: StaffLine = lines[Math.max(lines.indexOf(line) - 1, 0)];
                    const distanceBetweenStaffLines: number = line.PositionAndShape.RelativePosition.y -
                        previousStaffLine.PositionAndShape.RelativePosition.y -
                        previousStaffLine.RulesStaffHeight;
                    return -distanceBetweenStaffLines / 2;
                };
            }
            idealY = splitPlacementY(staffLine);

            // must consider the upperWedge starting/ending tip for the comparison with the SkyLine
            idealY += wedgeOpeningLength / 2;
            if (!sameStaffLine) {
                endIdealY = splitPlacementY(endStaffLine) + endStaffLine.ScaledWedgeOpeningLength / 2;
            }

            // must check SkyLine for possible collisions within the Length of the Expression
            // find the corresponding min value for the given Length
            let minSkyLineValueForExpressionLength: number = skyBottomLineCalculator.getSkyLineMinInRange(upperStartX, upperEndX);

            // if collisions, then set the Height accordingly
            if (minSkyLineValueForExpressionLength < idealY) {
                idealY = minSkyLineValueForExpressionLength;
            }
            const withinCrossedBeam: boolean = false;

            // special case - wedge must be drawn within the boundaries of a crossedBeam
            if (staffLine.ParentStaff.ParentInstrument.Staves.length > 1 && currentStaffLineIndex > 0) {
                // find GraphicalStaffEntries closest to wedge's xPositions
                const closestToStartStaffEntry: GraphicalStaffEntry = staffLine.findClosestStaffEntry(upperStartX);
                const closestToEndStaffEntry: GraphicalStaffEntry = staffLine.findClosestStaffEntry(upperEndX);

                if (closestToStartStaffEntry && closestToEndStaffEntry) {
                    // must check both StaffLines
                    const startVerticalContainer: VerticalGraphicalStaffEntryContainer = closestToStartStaffEntry.parentVerticalContainer;
                    // const endVerticalContainer: VerticalGraphicalStaffEntryContainer = closestToEndStaffEntry.parentVerticalContainer;
                    const formerStaffLineIndex: number = currentStaffLineIndex - 1;
                    if (startVerticalContainer) {
                        // withinCrossedBeam = this.areStaffEntriesWithinCrossedBeam(startVerticalContainer,
                        // endVerticalContainer, currentStaffLineIndex, formerStaffLineIndex);
                    }

                    if (withinCrossedBeam) {
                        const formerStaffLine: StaffLine = musicSystem.StaffLines[formerStaffLineIndex];
                        if (formerStaffLine) { // can be undefined if staff.Visible = false (e.g. piano)
                            const formerStaffLineMaxBottomLineValue: number = formerStaffLine.SkyBottomLineCalculator.
                                                                              getBottomLineMaxInRange(upperStartX, upperEndX);
                            const distanceBetweenStaffLines: number = staffLine.PositionAndShape.RelativePosition.y -
                                formerStaffLine.PositionAndShape.RelativePosition.y;
                            const relativeSkyLineHeight: number = distanceBetweenStaffLines - formerStaffLineMaxBottomLineValue;
                            idealY = (relativeSkyLineHeight - staffLine.RulesStaffHeight) / 2 + staffLine.RulesStaffHeight;
                        }
                    }
                }
            }

            // do the same in case of a Wedge ending at another StaffLine
            if (!sameStaffLine) {
                minSkyLineValueForExpressionLength = endStaffLine.SkyBottomLineCalculator.getSkyLineMinInRange(lowerStartX, lowerEndX);

                if (minSkyLineValueForExpressionLength < endIdealY) {
                    endIdealY = minSkyLineValueForExpressionLength;
                }

                endIdealY -= endStaffLine.ScaledWedgeOpeningLength / 2;
            }

            if (!withinCrossedBeam) {
                idealY -= wedgeOpeningLength / 2;
                idealY -= wedgeVerticalMargin;
            }
            if (!sameStaffLine) {
                endIdealY -= endStaffLine.ScaledWedgeVerticalMargin;
            }
        }

        // now we have the correct placement Height for the Expression
        // the idealY is calculated relative to the currentStaffLine

        graphicalContinuousDynamic.Lines.length = 0;
        // create wedges (crescendo / decrescendo lines)
        if (isSoftAccent) {
            graphicalContinuousDynamic.createFirstHalfCrescendoLines(upperStartX, upperEndX, idealY);
            graphicalContinuousDynamic.createSecondHalfDiminuendoLines(lowerStartX, lowerEndX, idealY);
            graphicalContinuousDynamic.calcPsi();
        } else if (sameStaffLine && !isSoftAccent) {
            // either create crescendo or decrescendo lines, same principle / parameters.
            //   A wedge that the measures drawn cut off looks like its part after a system break, before one, or between two.
            if (startIsClipped && endIsClipped) {
                graphicalContinuousDynamic.createInbetweenLines(upperStartX, upperEndX, idealY);
            } else if (startIsClipped) {
                graphicalContinuousDynamic.createSecondHalfLines(upperStartX, upperEndX, idealY);
            } else if (endIsClipped) {
                graphicalContinuousDynamic.createFirstHalfLines(upperStartX, upperEndX, idealY);
            } else {
                graphicalContinuousDynamic.createLines(upperStartX, upperEndX, idealY);
            }
            graphicalContinuousDynamic.calcPsi();
        } else {
            // two+ different Wedges
            // first wedge (like an inbetween wedge where the measures drawn cut off its start)
            if (startIsClipped) {
                graphicalContinuousDynamic.createInbetweenLines(upperStartX, upperEndX, idealY);
            } else {
                graphicalContinuousDynamic.createFirstHalfLines(upperStartX, upperEndX, idealY);
            }
            graphicalContinuousDynamic.calcPsi();

            // inbetween wedges: placed like the last wedge, starting where it does, at the ideal y unless their own staffline's notes
            //   etc. reach further there
            for (let i: number = 0; i < inbetweenWedges.length; i++) {
                const inbetweenWedge: GraphicalContinuousDynamicExpression = inbetweenWedges[i];
                const inbetweenStaffline: StaffLine = inbetweenWedge.ParentStaffLine;
                const inbetweenStartX: number = this.getWedgeStartAfterSystemBreak(inbetweenStaffline);
                const inbetweenEndX: number = inbetweenStaffline.PositionAndShape.Size.width;
                let betweenIdealY: number = splitPlacementY(inbetweenStaffline);

                if (placement === PlacementEnum.Below) {
                    betweenIdealY -= inbetweenStaffline.ScaledWedgeOpeningLength / 2;
                    const maxBottomLineValueForExpressionLength: number =
                        inbetweenStaffline.SkyBottomLineCalculator.getBottomLineMaxInRange(inbetweenStartX, inbetweenEndX);
                    if (maxBottomLineValueForExpressionLength > betweenIdealY) {
                        betweenIdealY = maxBottomLineValueForExpressionLength;
                    }
                    betweenIdealY += inbetweenStaffline.ScaledWedgeOpeningLength / 2;
                    betweenIdealY += inbetweenStaffline.ScaledWedgeVerticalMargin;
                } else if (placement === PlacementEnum.Above) {
                    betweenIdealY += inbetweenStaffline.ScaledWedgeOpeningLength / 2;
                    const minSkyLineValueForExpressionLength: number =
                        inbetweenStaffline.SkyBottomLineCalculator.getSkyLineMinInRange(inbetweenStartX, inbetweenEndX);
                    if (minSkyLineValueForExpressionLength < betweenIdealY) {
                        betweenIdealY = minSkyLineValueForExpressionLength;
                    }
                    betweenIdealY -= inbetweenStaffline.ScaledWedgeOpeningLength / 2;
                    betweenIdealY -= inbetweenStaffline.ScaledWedgeVerticalMargin;
                }

                // for crescendo, we want the same look as on the last staffline: not starting with an intersection / starting wedge,
                //   for diminuendo the same look as on the first staffline: not ending in an intersection / looking finished
                inbetweenWedge.createInbetweenLines(inbetweenStartX, inbetweenEndX, betweenIdealY);
                inbetweenWedge.calcPsi();
            }

            // last wedge (none where the measures drawn cut off the end: the last staffline drawn has an inbetween wedge)
            if (endGraphicalContinuousDynamic) {
                endGraphicalContinuousDynamic.createSecondHalfLines(lowerStartX, lowerEndX, endIdealY);
                endGraphicalContinuousDynamic.calcPsi();
            }
        }
        this.dynamicExpressionMap.set(endAbsoluteTimestamp.RealValue, graphicalContinuousDynamic.PositionAndShape);
    }

    /**
     * Where a wedge that goes on from the previous system starts in the given staffline (its part after a system break): over the
     * end of the clef, key and time signature at the staffline's start.
     * @param staffLine the staffline
     * @returns the x relative to the staffline
     */
    private getWedgeStartAfterSystemBreak(staffLine: StaffLine): number {
        return staffLine.Measures[0].beginInstructionsWidth - staffLine.ScaledWedgeHorizontalMargin - 2 * staffLine.Scale;
    }

    /**
     * This method calculates the RelativePosition of a single GraphicalInstantaneousDynamicExpression.
     * @param graphicalInstantaneousDynamic Dynamic expression to be calculated
     * @param startPosInStaffline Starting point in staff line
     */
    protected calculateGraphicalInstantaneousDynamicExpression(graphicalInstantaneousDynamic: GraphicalInstantaneousDynamicExpression,
                                                               startPosInStaffline: PointF2D, timestamp: Fraction): void {
        // get Margin Dimensions
        const staffLine: StaffLine = graphicalInstantaneousDynamic.ParentStaffLine;
        if (!staffLine) {
            return; // TODO can happen when drawing range modified (osmd.setOptions({drawFromMeasureNumber...}))
        }

        const left: number = startPosInStaffline.x + graphicalInstantaneousDynamic.PositionAndShape.BorderMarginLeft;
        const right: number = startPosInStaffline.x + graphicalInstantaneousDynamic.PositionAndShape.BorderMarginRight;
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
        let yPosition: number = 0;

        // calculate yPosition according to Placement
        if (graphicalInstantaneousDynamic.Placement === PlacementEnum.Above) {
            const skyLineValue: number = skyBottomLineCalculator.getSkyLineMinForLabel(left, right);

            // if StaffLine part of multiStaff Instrument and not the first one, ideal yPosition middle of distance between Staves
            if (staffLine.isPartOfMultiStaffInstrument() && staffLine.ParentStaff !== staffLine.ParentStaff.ParentInstrument.Staves[0]) {
                const formerStaffLine: StaffLine = staffLine.ParentMusicSystem.StaffLines[staffLine.ParentMusicSystem.StaffLines.indexOf(staffLine) - 1];
                if (formerStaffLine) { // undefined if the staff above is hidden (Staff.Visible = false, e.g. piano left hand only)
                    const difference: number = staffLine?.PositionAndShape.RelativePosition.y -
                        formerStaffLine.PositionAndShape.RelativePosition.y - formerStaffLine.RulesStaffHeight;
                    // take always into account the size of the Dynamic
                    if (skyLineValue > -difference / 2) {
                        yPosition = -difference / 2;
                    } else {
                        yPosition = skyLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginBottom;
                    }
                } else {
                    // no staff line above to center between (its staff is hidden): above the sky line, like in a single-staff instrument
                    yPosition = skyLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginBottom;
                }
            } else {
                yPosition = skyLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginBottom;
            }

            graphicalInstantaneousDynamic.PositionAndShape.RelativePosition = new PointF2D(startPosInStaffline.x, yPosition);
        } else if (graphicalInstantaneousDynamic.Placement === PlacementEnum.Below) {
            const bottomLineValue: number = skyBottomLineCalculator.getBottomLineMaxForLabel(left, right);
            // if StaffLine part of multiStaff Instrument and not the last one, ideal yPosition middle of distance between Staves
            const lastStaff: Staff = staffLine.ParentStaff.ParentInstrument.Staves[staffLine.ParentStaff.ParentInstrument.Staves.length - 1];
            if (staffLine.isPartOfMultiStaffInstrument() && staffLine.ParentStaff !== lastStaff) {
                const nextStaffLine: StaffLine = staffLine.ParentMusicSystem.StaffLines[staffLine.ParentMusicSystem.StaffLines.indexOf(staffLine) + 1];
                if (nextStaffLine) { // undefined if the staff below is hidden (Staff.Visible = false, e.g. piano right hand only)
                    const difference: number = nextStaffLine.PositionAndShape.RelativePosition.y -
                        staffLine.PositionAndShape.RelativePosition.y - staffLine.RulesStaffHeight;
                    const border: number = graphicalInstantaneousDynamic.PositionAndShape.BorderMarginBottom;
                    // take always into account the size of the Dynamic
                    if (bottomLineValue + border < staffLine.RulesStaffHeight + difference / 2) {
                        yPosition = staffLine.RulesStaffHeight + difference / 2;
                    } else {
                        yPosition = bottomLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginTop;
                    }
                } else {
                    // no staff line below to center between (its staff is hidden): below the bottom line, like in a single-staff instrument
                    yPosition = bottomLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginTop;
                }
            } else {
                yPosition = bottomLineValue - graphicalInstantaneousDynamic.PositionAndShape.BorderMarginTop;
            }

            graphicalInstantaneousDynamic.PositionAndShape.RelativePosition = new PointF2D(startPosInStaffline.x, yPosition);
        }
        graphicalInstantaneousDynamic.updateSkyBottomLine();
    }

    protected calcGraphicalRepetitionEndingsRecursively(repetition: Repetition): void {
        return;
    }

    /**
     * Calculate a single GraphicalRepetition.
     * @param start
     * @param end
     * @param numberText
     * @param offset
     * @param leftOpen
     * @param rightOpen
     */
    protected layoutSingleRepetitionEnding(start: GraphicalMeasure, end: GraphicalMeasure, numberText: string,
                                           offset: number, leftOpen: boolean, rightOpen: boolean): void {
        return;
    }

    /** Creates the label of an expression's text (words, a tempo text ...) with its margins, not yet positioned: for
     *  calculateLabel(), which places it by the sky/bottom line, and placeWordsBesideSameTimeDynamic(). */
    protected createExpressionLabel(staffLine: StaffLine,
                                    combinedString: string,
                                    style: FontStyles,
                                    placement: PlacementEnum,
                                    fontHeight: number,
                                    textAlignment: TextAlignmentEnum = TextAlignmentEnum.CenterBottom): GraphicalLabel {
        const label: Label = new Label(combinedString, textAlignment);
        label.fontStyle = style;
        label.fontHeight = fontHeight;

        // TODO_RR: TextHeight from first Entry
        const graphLabel: GraphicalLabel = new GraphicalLabel(label, fontHeight, label.textAlignment, this.rules, staffLine.PositionAndShape);
        const marginFactor: number = 1.1;

        if (placement === PlacementEnum.Below) {
            graphLabel.Label.textAlignment = TextAlignmentEnum.LeftTop;
        }

        graphLabel.setLabelPositionAndShapeBorders();
        graphLabel.PositionAndShape.BorderMarginBottom *= marginFactor;
        graphLabel.PositionAndShape.BorderMarginTop *= marginFactor;
        graphLabel.PositionAndShape.BorderMarginLeft *= marginFactor;
        graphLabel.PositionAndShape.BorderMarginRight *= marginFactor;
        return graphLabel;
    }

    protected calculateLabel(staffLine: StaffLine,
                             relative: PointF2D,
                             combinedString: string,
                             style: FontStyles,
                             placement: PlacementEnum,
                             fontHeight: number,
                             textAlignment: TextAlignmentEnum = TextAlignmentEnum.CenterBottom,
                             yPadding: number = 0,
                             reservedRight: number = undefined): GraphicalLabel {
        const graphLabel: GraphicalLabel = this.createExpressionLabel(staffLine, combinedString, style, placement, fontHeight, textAlignment);

        let left: number = relative.x + graphLabel.PositionAndShape.BorderMarginLeft;
        let right: number = relative.x + graphLabel.PositionAndShape.BorderMarginRight;

        // check if GraphicalLabel exceeds the StaffLine's borders.
        if (right > staffLine.PositionAndShape.Size.width) {
            right = staffLine.PositionAndShape.Size.width - this.rules.MeasureRightMargin;
            left = right - graphLabel.PositionAndShape.MarginSize.width;
            relative.x = left - graphLabel.PositionAndShape.BorderMarginLeft;
        }
        if (left < staffLine.PositionAndShape.BorderMarginLeft) {
            const rightShift: number = staffLine.PositionAndShape.BorderMarginLeft - left + this.rules.LabelXOffsetForStafflineLeftOverflowCheck;
            left += rightShift;
            right += rightShift;
            relative.x += rightShift;
        }

        // find allowed position (where the Label can be positioned) from Sky- BottomLine
        //   (up to reservedRight: also clear of what is along the dashed line after the label, which is drawn level with it)
        let drawingHeight: number;
        const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
        const clearRight: number = Math.max(right, reservedRight ?? right);
        if (placement === PlacementEnum.Below) {
            drawingHeight = skyBottomLineCalculator.getBottomLineMaxForLabel(left, clearRight) + yPadding;
        } else {
            drawingHeight = skyBottomLineCalculator.getSkyLineMinForLabel(left, clearRight) - yPadding;
        }

        // set RelativePosition
        graphLabel.PositionAndShape.RelativePosition = new PointF2D(relative.x, drawingHeight);

        // update Sky- BottomLine
        if (placement === PlacementEnum.Below) {
            skyBottomLineCalculator.updateBottomLineWithLabel(left, right, graphLabel.PositionAndShape.BorderMarginBottom + drawingHeight);
        } else {
            skyBottomLineCalculator.updateSkyLineWithLabel(left, right, graphLabel.PositionAndShape.BorderMarginTop + drawingHeight);
        }
        return graphLabel;
    }

    /**
     * Calculates the dashed lines after texts (MusicXML `<dashes>`, e.g. "cresc. - - - -" or "rit. - - - -", see Dashes) for
     * the texts placed so far, unless their line is calculated already. Called after each kind of text is placed (verbal
     * dynamics, words, tempo words), so that what is placed later stays clear of the lines (they update the sky/bottom line).
     * The line starts after its text, on the text's baseline (ExpressionDashesYOffsetFromTextCenter), and ends before its stop position.
     * In the systems after its text's, it goes on from the start of the staffline, placed by the sky/bottom line there,
     * with the text again in brackets if RenderExpressionDashesContinuationText is set.
     */
    protected calculateDashedLinesAfterTexts(): void {
        if (!this.rules.RenderExpressionDashes) {
            return;
        }
        for (const musicSystem of this.musicSystems) {
            for (const staffLine of musicSystem.StaffLines) {
                for (const graphicalExpression of staffLine.AbstractExpressions) {
                    const dashes: Dashes = this.getDashesOfGraphicalExpression(graphicalExpression);
                    if (!dashes?.EndMeasure || !graphicalExpression.Label || this.calculatedDashes.has(dashes)) {
                        continue; // (no line, one without a stop, or a wedge)
                    }
                    this.calculatedDashes.add(dashes);
                    try {
                        this.calculateDashesOfLabel(dashes, graphicalExpression.Label, staffLine);
                    } catch (ex) {
                        // a line whose calculation fails isn't drawn, instead of failing the whole render
                        log.warn("MusicSheetCalculator.calculateDashedLinesAfterTexts: ", ex);
                    }
                }
            }
        }
    }

    /** The dashed lines calculated in the current calculation, see calculateDashedLinesAfterTexts(). */
    private calculatedDashes: Set<Dashes> = new Set();

    /**
     * The scale of a dashed line after a text (see Dashes) in a staffline: the staffline's scale, or 1 for the line
     * after a tempo text ("rit. - - - -"), which keeps the system's size like its text.
     */
    private getDashesScale(dashes: Dashes, staffLine: StaffLine): number {
        return dashes.TextExpression instanceof AbstractTempoExpression ? 1 : staffLine.Scale;
    }

    /** Returns the dashed line after the text of a graphical expression (see Dashes), undefined if it has none. */
    private getDashesOfGraphicalExpression(graphicalExpression: AbstractGraphicalExpression): Dashes {
        if (graphicalExpression instanceof GraphicalUnknownExpression) {
            // its label combines the words of a MultiExpression (see calculateMoodAndUnknownExpression())
            for (const entry of graphicalExpression.sourceMultiExpression?.EntriesList ?? []) {
                if ((entry.expression instanceof MoodExpression || entry.expression instanceof UnknownExpression) && entry.expression.Dashes) {
                    return entry.expression.Dashes;
                }
            }
            return undefined;
        }
        return graphicalExpression.SourceExpression?.Dashes;
    }

    /**
     * Returns where a dashed line after a text (see Dashes) ends: the last measure it reaches and the x position of its end
     * relative to that measure's staffline, ExpressionDashesEndPadding before the notes at its stop position or before the barline.
     * A line that stops in a measure that isn't drawn ends with the last measure drawn before it.
     * Undefined if the line has no stop or none of its measures is drawn.
     * @param dashes the line
     * @param staffIndex the index of the staff in the sheet
     */
    protected getDashesEnd(dashes: Dashes, staffIndex: number): { measure: GraphicalMeasure, x: number } {
        if (!dashes.EndMeasure) {
            return undefined;
        }
        const startIndex: number = dashes.StartMeasure.measureListIndex;
        let endIndex: number = dashes.EndMeasure.measureListIndex;
        // a stop at the start of a measure, e.g. before the dynamic there: the line ends with the measure before
        let endsWithMeasure: boolean = dashes.EndTimestamp.RealValue <= 0 && endIndex > startIndex;
        if (endsWithMeasure) {
            endIndex--;
        }
        let endMeasure: GraphicalMeasure;
        for (; endIndex >= startIndex; endIndex--) {
            endMeasure = this.graphicalMusicSheet.MeasureList[endIndex]?.[staffIndex];
            if (endIndex <= this.rules.MaxMeasureToDrawIndex && endMeasure?.ParentStaffLine &&
                this.musicSystems.includes(endMeasure.ParentStaffLine.ParentMusicSystem)) {
                break;
            }
            endMeasure = undefined;
            endsWithMeasure = true; // e.g. after drawUpToMeasureNumber, or within a multiple rest
        }
        if (!endMeasure) {
            return undefined;
        }
        const measureBox: BoundingBox = endMeasure.PositionAndShape;
        let endX: number = measureBox.RelativePosition.x + measureBox.BorderRight;
        if (!endsWithMeasure) {
            for (const staffEntry of endMeasure.staffEntries) {
                if (staffEntry.relInMeasureTimestamp?.RealValue >= dashes.EndTimestamp.RealValue) {
                    endX = measureBox.RelativePosition.x + staffEntry.PositionAndShape.RelativePosition.x + staffEntry.PositionAndShape.BorderLeft;
                    break;
                }
            }
        }
        const endScale: number = this.getDashesScale(dashes, endMeasure.ParentStaffLine);
        return { measure: endMeasure, x: endX - this.rules.ExpressionDashesEndPadding * endScale };
    }

    /**
     * Returns the x position (relative to the staffline) up to which a dashed line after a text (see Dashes) runs in the
     * staffline of its text: its end, or the end of the staffline if it goes on in a later system. Undefined if no line is
     * drawn (RenderExpressionDashes, a line without a stop).
     * @param dashes the line
     * @param staffLine the staffline of the text
     */
    protected getDashesEndXInStaffLine(dashes: Dashes, staffLine: StaffLine): number {
        if (!this.rules.RenderExpressionDashes) {
            return undefined;
        }
        const end: { measure: GraphicalMeasure, x: number } = this.getDashesEnd(dashes, staffLine.ParentStaff.idInMusicSheet);
        if (!end) {
            return undefined;
        }
        return end.measure.ParentStaffLine === staffLine ? end.x : staffLine.PositionAndShape.Size.width;
    }

    /**
     * Calculates the dashed line after a placed text (see calculateDashedLinesAfterTexts()): its part in the text's staffline and the parts
     * in the stafflines of the following systems up to its end, and updates the sky/bottom lines with them.
     * @param dashes the line
     * @param textLabel the placed label of the text
     * @param staffLine the staffline of the label
     */
    protected calculateDashesOfLabel(dashes: Dashes, textLabel: GraphicalLabel, staffLine: StaffLine): void {
        const staffIndex: number = staffLine.ParentStaff.idInMusicSheet;
        const end: { measure: GraphicalMeasure, x: number } = this.getDashesEnd(dashes, staffIndex);
        if (!end) {
            return;
        }
        // for the paddings, minimum length, dashes and gaps, not the line width. Later stafflines take their own scale.
        const scale: number = this.getDashesScale(dashes, staffLine);
        const textPadding: number = this.rules.ExpressionDashesTextPadding * scale;
        const endPadding: number = this.rules.ExpressionDashesEndPadding * scale;
        const minLength: number = this.rules.ExpressionDashesMinLength * scale;
        const endStaffLine: StaffLine = end.measure.ParentStaffLine;
        const isBelow: boolean = dashes.Placement === PlacementEnum.Below;
        const fontHeight: number = textLabel.Label.fontHeight;
        // The line is on the baseline of the text (ExpressionDashesYOffsetFromTextCenter). It takes the vertical space of the text in the
        //   sky/bottom line: the text's height, from yOffsetFromCenter + half a text height above the line to the rest below it.
        const yOffsetFromCenter: number = fontHeight * this.rules.ExpressionDashesYOffsetFromTextCenter;
        const spaceAbove: number = fontHeight / 2 + yOffsetFromCenter;
        const spaceBelow: number = fontHeight - spaceAbove;

        // the part after the text: the label's position relative to the staffline (the label of a verbal dynamic is in the
        //   dynamic's box)
        const textPosition: PointF2D = new PointF2D(0, 0);
        for (let box: BoundingBox = textLabel.PositionAndShape; box && box !== staffLine.PositionAndShape; box = box.Parent) {
            textPosition.x += box.RelativePosition.x;
            textPosition.y += box.RelativePosition.y;
        }
        const textBox: BoundingBox = textLabel.PositionAndShape;
        const startX: number = textPosition.x + textBox.BorderRight + textPadding;
        const y: number = textPosition.y + (textBox.BorderTop + textBox.BorderBottom) / 2 + yOffsetFromCenter;
        let endX: number = endStaffLine === staffLine ? end.x : staffLine.PositionAndShape.Size.width;
        // The line ends before an expression on its level, e.g. the dynamic it leads to, whose left half is before its note.
        for (const otherExpression of staffLine.AbstractExpressions) {
            if (otherExpression.Label === textLabel) {
                continue;
            }
            const isDynamic: boolean = otherExpression instanceof GraphicalInstantaneousDynamicExpression ||
                otherExpression instanceof GraphicalContinuousDynamicExpression;
            const otherBox: BoundingBox = isDynamic ? otherExpression.PositionAndShape : otherExpression.Label?.PositionAndShape;
            if (!otherBox || otherBox.Parent !== staffLine.PositionAndShape) {
                continue;
            }
            const otherLeft: number = otherBox.RelativePosition.x + otherBox.BorderLeft;
            if (otherLeft > startX && otherLeft - endPadding < endX &&
                otherBox.RelativePosition.y + otherBox.BorderTop < y && otherBox.RelativePosition.y + otherBox.BorderBottom > y) {
                endX = otherLeft - endPadding;
            }
        }
        if (endX - startX >= minLength) {
            new GraphicalDashes(dashes, staffLine, new PointF2D(startX, y), new PointF2D(endX, y), textLabel, false, scale);
            if (isBelow) {
                staffLine.SkyBottomLineCalculator.updateBottomLineWithLabel(startX, endX, y + spaceBelow);
            } else {
                staffLine.SkyBottomLineCalculator.updateSkyLineWithLabel(startX, endX, y - spaceAbove);
            }
        }

        // the parts in the following systems, without the text: from the start of the staffline, placed like a text there
        const partStaffLines: StaffLine[] = [staffLine];
        const endIndex: number = end.measure.parentSourceMeasure.measureListIndex;
        for (let measureIndex: number = dashes.StartMeasure.measureListIndex + 1; measureIndex <= endIndex; measureIndex++) {
            const partStaffLine: StaffLine = this.graphicalMusicSheet.MeasureList[measureIndex]?.[staffIndex]?.ParentStaffLine;
            if (!partStaffLine || partStaffLines.includes(partStaffLine) || !this.musicSystems.includes(partStaffLine.ParentMusicSystem)) {
                continue;
            }
            partStaffLines.push(partStaffLine);
            const partScale: number = this.getDashesScale(dashes, partStaffLine);
            const partTextPadding: number = this.rules.ExpressionDashesTextPadding * partScale;
            const partMinLength: number = this.rules.ExpressionDashesMinLength * partScale;
            // the reminder and its sky/bottom line space follow the part's scale (kept exact when the scales match)
            const partFontHeight: number = partScale === scale ? fontHeight : fontHeight * partScale / scale;
            const partYOffsetFromCenter: number = partFontHeight * this.rules.ExpressionDashesYOffsetFromTextCenter;
            const partSpaceAbove: number = partFontHeight / 2 + partYOffsetFromCenter;
            const partSpaceBelow: number = partFontHeight - partSpaceAbove;
            const firstMeasure: GraphicalMeasure = partStaffLine.Measures[0];
            const partStartX: number = firstMeasure.PositionAndShape.RelativePosition.x + firstMeasure.beginInstructionsWidth;
            const partEndX: number = partStaffLine === endStaffLine ? end.x : partStaffLine.PositionAndShape.Size.width;
            if (partEndX - partStartX < partMinLength) {
                continue;
            }
            const skyBottomLineCalculator: SkyBottomLineCalculator = partStaffLine.SkyBottomLineCalculator;
            let partY: number;
            if (isBelow) {
                partY = skyBottomLineCalculator.getBottomLineMaxForLabel(partStartX, partEndX) + partSpaceAbove;
                skyBottomLineCalculator.updateBottomLineWithLabel(partStartX, partEndX, partY + partSpaceBelow);
            } else {
                partY = skyBottomLineCalculator.getSkyLineMinForLabel(partStartX, partEndX) - partSpaceBelow;
                skyBottomLineCalculator.updateSkyLineWithLabel(partStartX, partEndX, partY - partSpaceAbove);
            }
            // "(cresc.)": the text again in brackets, as a reminder at the start of the system (Gould, Behind Bars, p. 106)
            let lineStartX: number = partStartX;
            let reminderLabel: GraphicalLabel;
            if (this.rules.RenderExpressionDashesContinuationText && !textLabel.Label.text.includes("\n")) {
                const reminder: Label = new Label(`(${textLabel.Label.text.trim()})`, TextAlignmentEnum.LeftBottom);
                reminder.fontStyle = textLabel.Label.fontStyle;
                reminder.font = textLabel.Label.font;
                reminder.fontFamily = textLabel.Label.fontFamily;
                reminder.fontHeight = partFontHeight;
                reminder.colorDefault = textLabel.Label.colorDefault;
                reminder.language = textLabel.Label.language;
                reminderLabel = new GraphicalLabel(reminder, partFontHeight, reminder.textAlignment, this.rules, partStaffLine.PositionAndShape);
                reminderLabel.SVGClass = textLabel.SVGClass;
                reminderLabel.ColorXML = textLabel.ColorXML;
                reminderLabel.setLabelPositionAndShapeBorders();
                // bottom-aligned: its vertical center is half a text height above its position
                reminderLabel.PositionAndShape.RelativePosition = new PointF2D(partStartX, partY - partYOffsetFromCenter + partFontHeight / 2);
                lineStartX = partStartX + reminderLabel.PositionAndShape.BorderRight + partTextPadding;
                if (partEndX - lineStartX < partMinLength) {
                    continue; // (the reminder alone would say less than no line: the text is in the system before)
                }
            }
            const part: GraphicalDashes = new GraphicalDashes(
                dashes, partStaffLine, new PointF2D(lineStartX, partY), new PointF2D(partEndX, partY), textLabel, true, partScale);
            part.ContinuationLabel = reminderLabel;
        }
    }

    protected calculateTempoExpressionsForMultiTempoExpression(sourceMeasure: SourceMeasure, multiTempoExpression: MultiTempoExpression,
                                                               measureIndex: number): void {
        // calculate absolute Timestamp
        const absoluteTimestamp: Fraction = Fraction.plus(sourceMeasure.AbsoluteTimestamp, multiTempoExpression.Timestamp);
        const measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[measureIndex];
        let relative: PointF2D = new PointF2D();

        if (multiTempoExpression.ContinuousTempo || multiTempoExpression.InstantaneousTempo) {
            // TempoExpressions always on the first visible System's StaffLine // TODO is it though?
            if (!measures[0]) {
                return;
            }
            let staffLine: StaffLine = measures[0].ParentStaffLine;
            let firstVisibleMeasureX: number = measures[0].PositionAndShape.RelativePosition.x;
            let verticalIndex: number = 0;
            for (let j: number = 0; j < measures.length; j++) {
                if (!measures[j].ParentStaffLine || measures[j].ParentStaffLine.Measures.length === 0) {
                    continue;
                }

                if (measures[j].ParentStaffLine.Measures.length > 0) {
                    staffLine = measures[j].ParentStaffLine;
                    firstVisibleMeasureX = measures[j].PositionAndShape.RelativePosition.x;
                    verticalIndex = j;
                    break;
                }
            }
            if (!staffLine) {
                return; // the measure is after the last system drawn (drawUpToSystemNumber): not in a staffline
            }
            relative = this.getRelativePositionInStaffLineFromTimestamp(absoluteTimestamp,
                                                                        verticalIndex,
                                                                        staffLine,
                                                                        staffLine.isPartOfMultiStaffInstrument(),
                                                                        firstVisibleMeasureX);

            // placed above the staff, see calculateTempoExpressions()
            if (multiTempoExpression.EntriesList.length > 0 &&
                multiTempoExpression.EntriesList[0].Expression instanceof InstantaneousTempoExpression) {
                // if an InstantaniousTempoExpression exists at the very beginning then
                // check if expression is positioned at first ever StaffEntry and
                // check if MusicSystem is first MusicSystem
                if (staffLine.Measures[0].staffEntries.length > 0 &&
                    Math.abs(relative.x - staffLine.Measures[0].staffEntries[0].PositionAndShape.RelativePosition.x) === 0 &&
                    staffLine.ParentMusicSystem === this.musicSystems[0]) {
                    const firstInstructionEntry: GraphicalStaffEntry = staffLine.Measures[0].FirstInstructionStaffEntry;
                    if (firstInstructionEntry) {
                        const lastInstruction: AbstractGraphicalInstruction = CollectionUtil.getLastElement(firstInstructionEntry.GraphicalInstructions);
                        relative.x = lastInstruction.PositionAndShape.RelativePosition.x;
                    }
                    if (this.rules.CompactMode) {
                        relative.x = staffLine.PositionAndShape.RelativePosition.x +
                            staffLine.Measures[0].PositionAndShape.RelativePosition.x;
                    }
                }
            }

            // const addAtLastList: GraphicalObject[] = [];
            for (const entry of multiTempoExpression.EntriesList) {
                // A metronome mark with print-object="no" sets the tempo, but isn't drawn.
                if (entry.Expression instanceof InstantaneousTempoExpression && !entry.Expression.printObject) {
                    continue;
                }
                if (entry.Expression instanceof InstantaneousTempoExpression && entry.Expression.isMetronomeMark) {
                    continue;
                }
                // Render each distinct tempo marking only once per position. MusicXML from part-based exporters (e.g.
                //   Finale) often repeats a tempo marking in every part, and all of them are placed on this (first
                //   visible) staff line, which stacked "Andante Simplice." five times above the first system of
                //   CharlesGounod_Meditation. A marking given twice in one part is skipped just the same.
                if (this.isTempoMarkingAlreadyRendered(staffLine, entry.Expression, absoluteTimestamp)) {
                    continue;
                }
                let textAlignment: TextAlignmentEnum = this.rules.TempoExpressionTextAlignment;
                if (this.rules.CompactMode) {
                    textAlignment = TextAlignmentEnum.LeftBottom;
                }
                const graphLabel: GraphicalLabel = this.calculateLabel(staffLine,
                                                                       relative,
                                                                       entry.label,
                                                                       multiTempoExpression.getFontstyleOfFirstEntry(),
                                                                       entry.Expression.Placement,
                                                                       this.rules.UnknownTextHeight,
                                                                       textAlignment,
                                                                       this.rules.TempoYSpacing,
                                                                       entry.Expression.Dashes ?
                                                                           this.getDashesEndXInStaffLine(entry.Expression.Dashes, staffLine) : undefined);
                graphLabel.SVGClass = "osmd-tempo";
                if (entry.Expression.ColorXML && this.rules.ExpressionsUseXMLColor) {
                    graphLabel.ColorXML = entry.Expression.ColorXML;
                }
                graphLabel.Label.language = entry.Expression.language;

                if (entry.Expression instanceof InstantaneousTempoExpression) {
                    // registers itself in staffLine.AbstractExpressions, which is what isTempoMarkingAlreadyRendered() checks
                    const graphicalTempoExpr: GraphicalInstantaneousTempoExpression = new GraphicalInstantaneousTempoExpression(entry.Expression, graphLabel);
                    if (!graphicalTempoExpr.ParentStaffLine) {
                        log.warn("Adding staffline didn't work");
                        // I am actually fooling the linter here and use the created object. This method needs refactoring,
                        // all graphical expression creations should be in one place and have basic stuff like labels, lines, ...
                        // in their constructor
                    }
                } else if (entry.Expression instanceof ContinuousTempoExpression) {
                    // TODO maybe create GraphicalContinuousTempoExpression class,
                    //   though the ContinuousTempoExpressions we have currently behave the same graphically (accelerando, ritardando, etc).
                    //   The behavior difference rather affects playback (e.g. ritardando, which gradually changes tempo)
                    // The constructor registers the expression in staffLine.AbstractExpressions; pushing it there a second
                    //   time (as before) made the drawer draw the label twice.
                    new GraphicalInstantaneousTempoExpression(entry.Expression, graphLabel);
                }
            }
        }
    }

    /** Whether tempo text has already been placed at this position, typically from another part. */
    protected isTempoMarkingAlreadyRendered(staffLine: StaffLine, tempoExpression: AbstractTempoExpression, absoluteTimestamp: Fraction): boolean {
        for (const graphicalExpression of staffLine.AbstractExpressions) {
            if (!(graphicalExpression instanceof GraphicalInstantaneousTempoExpression)) {
                continue;
            }
            const renderedExpression: AbstractTempoExpression = graphicalExpression.SourceExpression as AbstractTempoExpression;
            if (!renderedExpression.ParentMultiTempoExpression?.AbsoluteTimestamp.Equals(absoluteTimestamp)) {
                continue;
            }
            if ((renderedExpression.Label ?? "").trim() !== (tempoExpression.Label ?? "").trim()) {
                continue;
            }
            return true;
        }
        return false;
    }

    /** Whether two metronome marks print the same: note equations by their notes rather than their playback tempo,
     *  other marks by beat unit and bpm. */
    protected isSameMetronomeMark(first: InstantaneousTempoExpression, second: InstantaneousTempoExpression): boolean {
        const firstIsEquation: boolean = !!(first.metronomeNoteGroupLeft && first.metronomeNoteGroupRight);
        const secondIsEquation: boolean = !!(second.metronomeNoteGroupLeft && second.metronomeNoteGroupRight);
        if (firstIsEquation || secondIsEquation) {
            return firstIsEquation && secondIsEquation && first.metronomeRelation === second.metronomeRelation &&
                this.isSameMetronomeNoteGroup(first.metronomeNoteGroupLeft, second.metronomeNoteGroupLeft) &&
                this.isSameMetronomeNoteGroup(first.metronomeNoteGroupRight, second.metronomeNoteGroupRight);
        }
        return first.TempoInBpm === second.TempoInBpm && first.beatUnit === second.beatUnit && first.dotCount === second.dotCount;
    }

    private isSameMetronomeNoteGroup(first: MetronomeNoteGroup, second: MetronomeNoteGroup): boolean {
        return first.notes.length === second.notes.length &&
            first.notes.every((note: MetronomeNote, index: number): boolean => note.type === second.notes[index].type &&
                note.dots === second.notes[index].dots && note.beam === second.notes[index].beam &&
                !!note.tied === !!second.notes[index].tied) &&
            first.tuplet?.actualNotes === second.tuplet?.actualNotes && first.tuplet?.normalNotes === second.tuplet?.normalNotes &&
            first.tuplet?.bracket === second.tuplet?.bracket && first.tuplet?.showNumber === second.tuplet?.showNumber;
    }

    protected createMetronomeMark(metronomeExpression: InstantaneousTempoExpression): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    protected layoutMetronomeMarks(): void {
        return;
    }

    protected graphicalMeasureCreatedCalculations(measure: GraphicalMeasure): void {
        return;
    }

    protected clearSystemsAndMeasures(): void {
        for (let idx: number = 0, len: number = this.graphicalMusicSheet.MusicPages.length; idx < len; ++idx) {
            const graphicalMusicPage: GraphicalMusicPage = this.graphicalMusicSheet.MusicPages[idx];
            for (let idx2: number = 0, len2: number = graphicalMusicPage.MusicSystems.length; idx2 < len2; ++idx2) {
                const musicSystem: MusicSystem = graphicalMusicPage.MusicSystems[idx2];
                for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
                    const staffLine: StaffLine = musicSystem.StaffLines[idx3];
                    if (!staffLine.ParentStaff.Visible) {
                        staffLine.Measures.length = 0;
                        // musicSystem.PositionAndShape.ChildElements = musicSystem.PositionAndShape.ChildElements.filter(
                        //     (child) => child !== staffLine.PositionAndShape
                        // );
                    }
                    // if (!staffLine) {
                    //     continue;
                    // }
                    // if (!staffLine.ParentStaff.Visible) {
                    //     musicSystem.StaffLines = musicSystem.StaffLines.slice(idx3);
                    //     musicSystem.PositionAndShape.ChildElements = musicSystem.PositionAndShape.ChildElements.filter(
                    //         (child) => child !== staffLine.PositionAndShape
                    //     );
                    //     musicSystem.PositionAndShape.calculateBoundingBox();
                    //     idx3--;
                    //     continue;
                    // }
                    for (let idx4: number = 0, len4: number = staffLine.Measures.length; idx4 < len4; ++idx4) {
                        const graphicalMeasure: GraphicalMeasure = staffLine.Measures[idx4];
                        if (graphicalMeasure.FirstInstructionStaffEntry) {
                            const index: number = graphicalMeasure.PositionAndShape.ChildElements.indexOf(
                                graphicalMeasure.FirstInstructionStaffEntry.PositionAndShape
                            );
                            if (index > -1) {
                                graphicalMeasure.PositionAndShape.ChildElements.splice(index, 1);
                            }
                            graphicalMeasure.FirstInstructionStaffEntry = undefined;
                            graphicalMeasure.beginInstructionsWidth = 0.0;
                        }
                        if (graphicalMeasure.LastInstructionStaffEntry) {
                            const index: number = graphicalMeasure.PositionAndShape.ChildElements.indexOf(
                                graphicalMeasure.LastInstructionStaffEntry.PositionAndShape
                            );
                            if (index > -1) {
                                graphicalMeasure.PositionAndShape.ChildElements.splice(index, 1);
                            }
                            graphicalMeasure.LastInstructionStaffEntry = undefined;
                            graphicalMeasure.endInstructionsWidth = 0.0;
                        }
                    }
                    staffLine.Measures = [];
                    staffLine.PositionAndShape.ChildElements = [];
                }
                musicSystem.StaffLines.length = 0;
                musicSystem.PositionAndShape.ChildElements = [];
            }
            graphicalMusicPage.MusicSystems = [];
            graphicalMusicPage.PositionAndShape.ChildElements = [];
        }
        this.graphicalMusicSheet.MusicPages = [];
    }

    protected handleVoiceEntry(voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry,
                               accidentalCalculator: AccidentalCalculator, openLyricWords: LyricWord[],
                               activeClef: ClefInstruction,
                               openTuplets: Tuplet[], openBeams: Beam[],
                               octaveShiftValue: OctaveEnum, staffIndex: number,
                               linkedNotes: Note[] = undefined,
                               sourceStaffEntry: SourceStaffEntry = undefined): OctaveEnum {
        // The MusicXML's stems up or down were set for the voices together, so they don't apply in a measure where a voice is left
        //   out of the layout as if it weren't there: e.g. a hymn's alto alone gets stems by pitch, not down as under the soprano.
        const stemDirectionXmlApplies: boolean =
            voiceEntry.StemDirectionXml !== StemDirectionType.Up && voiceEntry.StemDirectionXml !== StemDirectionType.Down ||
            !this.leftOutVoicePresentInMeasure(voiceEntry);
        if (voiceEntry.StemDirectionXml !== StemDirectionType.Undefined &&
            this.rules.SetWantedStemDirectionByXml &&
            voiceEntry.StemDirectionXml !== undefined &&
            stemDirectionXmlApplies) {
                voiceEntry.WantedStemDirection = voiceEntry.StemDirectionXml;
        } else {
            this.calculateStemDirectionFromVoices(voiceEntry);
        }
        // if GraphicalStaffEntry has been created earlier (because of Tie), then the GraphicalNotesLists have also been created
        const gve: GraphicalVoiceEntry = graphicalStaffEntry.findOrCreateGraphicalVoiceEntry(voiceEntry);
        gve.octaveShiftValue = octaveShiftValue;
        // check for Tabs:
        const tabStaffEntry: GraphicalStaffEntry = graphicalStaffEntry.tabStaffEntry;
        let graphicalTabVoiceEntry: GraphicalVoiceEntry;
        if (tabStaffEntry) {
            graphicalTabVoiceEntry = tabStaffEntry.findOrCreateGraphicalVoiceEntry(voiceEntry);
        }

        for (let idx: number = 0, len: number = voiceEntry.Notes.length; idx < len; ++idx) {
            const note: Note = voiceEntry.Notes[idx];
            if (!note) {
                continue;
            }
            if (sourceStaffEntry !== undefined && sourceStaffEntry.Link !== undefined && linkedNotes !== undefined && linkedNotes.indexOf(note) > -1) {
                continue;
            }
            let graphicalNote: GraphicalNote;
            if (voiceEntry.IsGrace) {
                graphicalNote = this.rules.SymbolFactory.createGraceNote(note, gve, activeClef, this.rules, octaveShiftValue);
            } else {
                graphicalNote = this.rules.SymbolFactory.createNote(note, gve, activeClef, octaveShiftValue, this.rules, undefined);
                this.stafflineNoteCalculator.trackNote(graphicalNote);
            }
            if (note.Pitch) {
                this.checkNoteForAccidental(graphicalNote, accidentalCalculator, activeClef, octaveShiftValue);
            }
            this.resetYPositionForLeadSheet(graphicalNote.PositionAndShape);
            graphicalStaffEntry.addGraphicalNoteToListAtCorrectYPosition(gve, graphicalNote);
            graphicalNote.PositionAndShape.calculateBoundingBox();
            if (!this.leadSheet) {
                // Include the note in its beam if it's visible, or if its notehead is hidden but shared with a
                // visible unison note in another voice (print-object="no") - then its stem still has to join the
                // beam (emanating from the shared notehead) instead of becoming an orphan flagged note.
                // E.g. Beethoven Moonlight Sonata 1st mvt. m.37 (test_unison_notehead_moonlight_sonata_measure37).
                if (note.NoteBeam !== undefined && (note.isVisible() || note.sharesNoteheadWithVisibleUnisonNote())) {
                    if (!(note instanceof TabNote) || this.rules.TabBeamsRendered) {
                        this.handleBeam(graphicalNote, note.NoteBeam, openBeams);
                    }
                }
                // Same for its tuplet: hidden or not, the note is one of the tuplet's notes, so the tuplet number
                // (and bracket) has to span it. Leaving it out built the VF.Tuplet from the remaining notes and
                // centered the number over those, off the beam's center.
                // E.g. Debussy Arabesque no. 1 m.3 (test_unison_notehead_tuplet_arabesque_measure3).
                if (note.NoteTuplets.length > 0 && (note.isVisible() || note.sharesNoteheadWithVisibleUnisonNote())) {
                    // a note can be part of more than one tuplet (nested tuplets); add it to each of them
                    for (const noteTuplet of note.NoteTuplets) {
                        this.handleTuplet(graphicalNote, noteTuplet, openTuplets);
                    }
                }
            }

            // handle TabNotes:
            if (graphicalTabVoiceEntry) {
                // notes should be either TabNotes or RestNotes -> add all:
                const graphicalTabNote: GraphicalNote = this.rules.SymbolFactory.createNote(
                    note,
                    graphicalTabVoiceEntry,
                    activeClef,
                    octaveShiftValue,
                    this.rules,
                    undefined);
                tabStaffEntry.addGraphicalNoteToListAtCorrectYPosition(graphicalTabVoiceEntry, graphicalTabNote);
                graphicalTabNote.PositionAndShape.calculateBoundingBox();

                if (!this.leadSheet) {
                    for (const noteTuplet of note.NoteTuplets) {
                        this.handleTuplet(graphicalTabNote, noteTuplet, openTuplets);
                    }
                }
            }
        }
        if (voiceEntry.Articulations.length > 0) {
            this.handleVoiceEntryArticulations(voiceEntry.Articulations, voiceEntry, graphicalStaffEntry);
        }
        if (voiceEntry.TechnicalInstructions.length > 0) {
            this.handleVoiceEntryTechnicalInstructions(voiceEntry.TechnicalInstructions, voiceEntry, graphicalStaffEntry);
        }
        // The lyrics of a voice left out of the layout are drawn under the visible notes (see handleLyricsOfLeftOutVoices()), not
        //   here, where it's only laid out to carry e.g. a chord symbol (see voiceEntriesToLayOut()). A hidden voice laid out with
        //   EngravingRules.HiddenVoicesKeepLayout keeps them at its hidden notes, unless RenderLyricsOfHiddenVoices is false.
        if (voiceEntry.LyricsEntries.size() > 0 && !this.isLeftOutOfLayout(voiceEntry.ParentVoice) &&
            (this.rules.RenderLyricsOfHiddenVoices || !voiceEntry.ParentVoice.isHiddenInShownInstrument())) {
            this.handleVoiceEntryLyrics(voiceEntry, graphicalStaffEntry, openLyricWords);
        }
        if (voiceEntry.OrnamentContainer) {
            this.handleVoiceEntryOrnaments(voiceEntry.OrnamentContainer, voiceEntry, graphicalStaffEntry);
        }
        return octaveShiftValue;
    }

    protected resetYPositionForLeadSheet(psi: BoundingBox): void {
        if (this.leadSheet) {
            psi.RelativePosition = new PointF2D(psi.RelativePosition.x, 0.0);
        }
    }

    protected layoutVoiceEntries(graphicalStaffEntry: GraphicalStaffEntry, staffIndex: number): void {
        graphicalStaffEntry.PositionAndShape.RelativePosition = new PointF2D(0.0, 0.0);
        if (!this.leadSheet) {
            for (const gve of graphicalStaffEntry.graphicalVoiceEntries) {
                const graphicalNotes: GraphicalNote[] = gve.notes;
                if (graphicalNotes.length === 0) {
                    continue;
                }
                const voiceEntry: VoiceEntry = graphicalNotes[0].sourceNote.ParentVoiceEntry;
                const hasPitchedNote: boolean = graphicalNotes[0].sourceNote.Pitch !== undefined;
                this.layoutVoiceEntry(voiceEntry, graphicalNotes, graphicalStaffEntry, hasPitchedNote);
            }
        }
    }

    protected maxInstrNameLabelLength(): number {
        let maxLabelLength: number = 0.0;
        for (const instrument of this.graphicalMusicSheet.ParentMusicSheet.Instruments) {
            if (instrument.NameLabel?.print && instrument.Visible) {
                let renderedLabel: Label = instrument.NameLabel;
                if (!this.rules.RenderPartNames) {
                    renderedLabel = new Label("", renderedLabel.textAlignment, renderedLabel.font);
                }
                const graphicalLabel: GraphicalLabel = new GraphicalLabel(
                    renderedLabel, this.rules.InstrumentLabelTextHeight, TextAlignmentEnum.LeftCenter, this.rules);
                graphicalLabel.setLabelPositionAndShapeBorders();
                maxLabelLength = Math.max(maxLabelLength, graphicalLabel.PositionAndShape.MarginSize.width);
            }
        }
        if (!this.rules.RenderPartNames) {
            return 0;
        }
        return maxLabelLength;
    }

    protected calculateSheetLabelBoundingBoxes(): void {
        const musicSheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;
        const defaultColorTitle: string = this.rules.DefaultColorTitle; // can be undefined => black
        if (musicSheet.Title !== undefined && this.rules.RenderTitle) {
            const title: GraphicalLabel = new GraphicalLabel(musicSheet.Title, this.rules.SheetTitleHeight, TextAlignmentEnum.CenterBottom, this.rules);
            title.Label.IsCreditLabel = true;
            title.Label.colorDefault = defaultColorTitle;
            title.SVGClass = "osmd-title";
            this.graphicalMusicSheet.Title = title;
            title.setLabelPositionAndShapeBorders();
        } else if (!this.rules.RenderTitle) {
            this.graphicalMusicSheet.Title = undefined; // clear label if rendering it was disabled after last render
        }
        if (musicSheet.Subtitle !== undefined && this.rules.RenderSubtitle) {
            const subtitle: GraphicalLabel = new GraphicalLabel(
                musicSheet.Subtitle, this.rules.SheetSubtitleHeight, TextAlignmentEnum.CenterCenter, this.rules);
            subtitle.Label.IsCreditLabel = true;
            subtitle.Label.colorDefault = defaultColorTitle;
            subtitle.SVGClass = "osmd-subtitle";
            this.graphicalMusicSheet.Subtitle = subtitle;
            subtitle.setLabelPositionAndShapeBorders();
        } else if (!this.rules.RenderSubtitle) {
            this.graphicalMusicSheet.Subtitle = undefined;
        }
        if (musicSheet.Composer !== undefined && this.rules.RenderComposer) {
            const composer: GraphicalLabel = new GraphicalLabel(
                musicSheet.Composer, this.rules.SheetComposerHeight, TextAlignmentEnum.RightCenter, this.rules);
            composer.Label.IsCreditLabel = true;
            composer.Label.colorDefault = defaultColorTitle;
            composer.SVGClass = "osmd-composer";
            this.graphicalMusicSheet.Composer = composer;
            composer.setLabelPositionAndShapeBorders();
        } else if (!this.rules.RenderComposer) {
            this.graphicalMusicSheet.Composer = undefined;
        }
        if (musicSheet.Lyricist !== undefined && this.rules.RenderLyricist) {
            const lyricist: GraphicalLabel = new GraphicalLabel(
                musicSheet.Lyricist, this.rules.SheetAuthorHeight, TextAlignmentEnum.LeftCenter, this.rules);
            lyricist.Label.IsCreditLabel = true;
            lyricist.Label.colorDefault = defaultColorTitle;
            lyricist.SVGClass = "osmd-lyricist";
            this.graphicalMusicSheet.Lyricist = lyricist;
            lyricist.setLabelPositionAndShapeBorders();
        } else if (!this.rules.RenderLyricist) {
            this.graphicalMusicSheet.Lyricist = undefined;
        }
        if (musicSheet.Copyright !== undefined && this.rules.RenderCopyright) {
            const copyright: GraphicalLabel = new GraphicalLabel(
                musicSheet.Copyright, this.rules.SheetCopyrightHeight, TextAlignmentEnum.CenterBottom, this.rules);
                copyright.Label.IsCreditLabel = true;
                copyright.Label.colorDefault = defaultColorTitle;
            copyright.SVGClass = "osmd-copyright";
            this.graphicalMusicSheet.Copyright = copyright;
            copyright.setLabelPositionAndShapeBorders();
        } else if (!this.rules.RenderCopyright) {
            this.graphicalMusicSheet.Copyright = undefined;
        }
        this.calculateFirstPageCreditWordLabels();
    }

    private calculateFirstPageCreditWordLabels(): void {
        this.graphicalMusicSheet.FirstPageCreditWords = [];
        if (!this.rules.ReadFirstPageCreditWords || !this.rules.RenderFirstPageCreditWords) {
            return;
        }
        const musicSheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;
        const availableWidth: number = musicSheet.pageWidth - this.rules.PageLeftMargin - this.rules.PageRightMargin;
        let nextY: number = this.rules.RenderTitle ?
            this.rules.TitleTopDistance + this.rules.SheetTitleHeight + this.rules.TitleBottomDistance + 2 :
            (this.rules.CompactMode ? this.rules.PageTopMarginNarrow : this.rules.PageTopMargin) + 1;
        const subtitle: GraphicalLabel = this.graphicalMusicSheet.Subtitle;
        if (subtitle && this.rules.RenderTitle && this.rules.RenderSubtitle) {
            nextY = Math.max(nextY, this.subtitleRelativeY(subtitle) + subtitle.PositionAndShape.BorderBottom +
                this.rules.TitleBottomDistance + 1);
        }
        for (const credit of musicSheet.FirstPageCreditWords) {
            const wrapped: Label = new Label(this.wrapFirstPageCreditWords(credit, availableWidth), credit.textAlignment,
                credit.font, credit.print);
            wrapped.fontFamily = credit.fontFamily;
            wrapped.fontStyle = credit.fontStyle;
            wrapped.language = credit.language;
            const label: GraphicalLabel = new GraphicalLabel(
                wrapped, this.rules.SheetSubtitleHeight, credit.textAlignment, this.rules);
            label.Label.IsCreditLabel = true;
            label.Label.colorDefault = this.rules.DefaultColorTitle;
            label.SVGClass = "osmd-credit";
            label.setLabelPositionAndShapeBorders();
            label.PositionAndShape.RelativePosition = new PointF2D(0, nextY);
            this.graphicalMusicSheet.FirstPageCreditWords.push(label);
            nextY += label.PositionAndShape.MarginSize.height + 1;
        }
    }

    private wrapFirstPageCreditWords(credit: Label, availableWidth: number): string {
        const fits: (text: string) => boolean = (text: string): boolean => this.rules.SheetSubtitleHeight *
            this.rules.TextMeasurer.computeTextWidthToHeightRatio(
                text, credit.font, credit.fontStyle, credit.fontFamily) <= availableWidth;
        const lines: string[] = [];
        for (const original of credit.text.split(/\r?\n/)) {
            let remaining: string[] = Array.from(original);
            while (remaining.length > 0 && !fits(remaining.join(""))) {
                let end: number = 1;
                while (end < remaining.length && fits(remaining.slice(0, end + 1).join(""))) {
                    end++;
                }
                const space: number = remaining.lastIndexOf(" ", end);
                const cut: number = space > 0 ? space : end;
                lines.push(remaining.slice(0, cut).join("").trimEnd());
                remaining = remaining.slice(cut);
                while (remaining[0] === " ") {
                    remaining.shift();
                }
            }
            lines.push(remaining.join(""));
        }
        return lines.join("\n");
    }

    protected checkMeasuresForWholeRestNotes(): void {
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const musicSystem: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
                const staffLine: StaffLine = musicSystem.StaffLines[idx3];
                for (let idx4: number = 0, len4: number = staffLine.Measures.length; idx4 < len4; ++idx4) {
                    const measure: GraphicalMeasure = staffLine.Measures[idx4];
                    if (measure.staffEntries.length === 1) {
                        const gse: GraphicalStaffEntry = measure.staffEntries[0];
                        if (gse.graphicalVoiceEntries.length > 0 && gse.graphicalVoiceEntries[0].notes.length === 1) {
                            const graphicalNote: GraphicalNote = gse.graphicalVoiceEntries[0].notes[0];
                            if (!graphicalNote.sourceNote.Pitch && (new Fraction(1, 2)).lt(graphicalNote.sourceNote.Length)) {
                                this.layoutMeasureWithWholeRest(graphicalNote, gse, measure);
                            }
                        }
                    }
                }
            }
        }
    }

    protected optimizeRestNotePlacement(graphicalStaffEntry: GraphicalStaffEntry, measure: GraphicalMeasure): void {
        if (graphicalStaffEntry.graphicalVoiceEntries.length === 0) {
            return;
        }
        const voice1Notes: GraphicalNote[] = graphicalStaffEntry.graphicalVoiceEntries[0].notes;
        if (voice1Notes.length === 0) {
            return;
        }
        const voice1Note1: GraphicalNote = voice1Notes[0];
        const voice1Note1IsRest: boolean = voice1Note1.sourceNote.isRest();
        if (graphicalStaffEntry.graphicalVoiceEntries.length === 2) {
            let voice2Note1IsRest: boolean = false;
            const voice2Notes: GraphicalNote[] = graphicalStaffEntry.graphicalVoiceEntries[1].notes;
            if (voice2Notes.length > 0) {
                const voice2Note1: GraphicalNote = voice2Notes[0];
                voice2Note1IsRest = voice2Note1.sourceNote.isRest();
            }
            if (voice1Note1IsRest && voice2Note1IsRest) {
                this.calculateTwoRestNotesPlacementWithCollisionDetection(graphicalStaffEntry);
            } else if (voice1Note1IsRest || voice2Note1IsRest) {
                this.calculateRestNotePlacementWithCollisionDetectionFromGraphicalNote(graphicalStaffEntry);
            }
        } else if (voice1Note1IsRest && graphicalStaffEntry !== measure.staffEntries[0] &&
            graphicalStaffEntry !== measure.staffEntries[measure.staffEntries.length - 1]) {
            const staffEntryIndex: number = measure.staffEntries.indexOf(graphicalStaffEntry);
            const previousStaffEntry: GraphicalStaffEntry = measure.staffEntries[staffEntryIndex - 1];
            const nextStaffEntry: GraphicalStaffEntry = measure.staffEntries[staffEntryIndex + 1];
            if (previousStaffEntry.graphicalVoiceEntries.length === 1) {
                const previousNote: GraphicalNote = previousStaffEntry.graphicalVoiceEntries[0].notes[0];
                if (previousNote.sourceNote.NoteBeam !== undefined && nextStaffEntry.graphicalVoiceEntries.length === 1) {
                    const nextNote: GraphicalNote = nextStaffEntry.graphicalVoiceEntries[0].notes[0];
                    if (nextNote.sourceNote.NoteBeam !== undefined && previousNote.sourceNote.NoteBeam === nextNote.sourceNote.NoteBeam) {
                        this.calculateRestNotePlacementWithinGraphicalBeam(
                            graphicalStaffEntry, voice1Note1, previousNote,
                            nextStaffEntry, nextNote
                        );
                        graphicalStaffEntry.PositionAndShape.calculateBoundingBox();
                    }
                }
            }
        }
    }

    protected getRelativePositionInStaffLineFromTimestamp(
        timestamp: Fraction, verticalIndex: number, staffLine: StaffLine,
        multiStaffInstrument: boolean, firstVisibleMeasureRelativeX: number = 0.0,
        useLeftStaffEntryBorder: boolean = false
    ): PointF2D {
        let relative: PointF2D = new PointF2D();
        let leftStaffEntry: GraphicalStaffEntry = undefined;
        let rightStaffEntry: GraphicalStaffEntry = undefined;
        const numEntries: number = this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers.length;
        const index: number = this.graphicalMusicSheet.GetInterpolatedIndexInVerticalContainers(timestamp);
        const leftIndex: number = Math.min(Math.floor(index), numEntries - 1);
        const rightIndex: number = Math.min(Math.ceil(index), numEntries - 1);
        if (leftIndex < 0 || verticalIndex < 0) {
            return relative;
        }
        leftStaffEntry = this.getFirstLeftNotNullStaffEntryFromContainer(leftIndex, verticalIndex, multiStaffInstrument);
        rightStaffEntry = this.getFirstRightNotNullStaffEntryFromContainer(rightIndex, verticalIndex, multiStaffInstrument);
        if (leftStaffEntry && rightStaffEntry) {
            let measureRelativeX: number = leftStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;
            if (firstVisibleMeasureRelativeX > 0) {
                measureRelativeX = firstVisibleMeasureRelativeX;
            }
            let leftX: number = leftStaffEntry.PositionAndShape.RelativePosition.x + measureRelativeX;
            let rightX: number = rightStaffEntry.PositionAndShape.RelativePosition.x + rightStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x;
            const endAfterRightStaffEntry: boolean = timestamp.RealValue > rightStaffEntry.getAbsoluteTimestamp().RealValue;
            // endAfterRightStaffEntry is an unfortunate case where the timestamp isn't correct for the last note in the piece,
            //   see test_wedge_diminuendo_duplicated.musicxml
            if (firstVisibleMeasureRelativeX > 0) {
                rightX = rightStaffEntry.PositionAndShape.RelativePosition.x + measureRelativeX;
            } else if (useLeftStaffEntryBorder &&
                (leftStaffEntry.getAbsoluteTimestamp().RealValue === timestamp.RealValue || endAfterRightStaffEntry)
            ) {
                leftX = leftStaffEntry.PositionAndShape.RelativePosition.x + leftStaffEntry.PositionAndShape.BorderLeft + measureRelativeX;
                rightX = leftX;
            }
            let timestampQuotient: number = 0.0;
            if (leftStaffEntry !== rightStaffEntry) {
                const leftTimestamp: Fraction = leftStaffEntry.getAbsoluteTimestamp();
                const rightTimestamp: Fraction = rightStaffEntry.getAbsoluteTimestamp();
                const leftDifference: Fraction = Fraction.minus(timestamp, leftTimestamp);
                timestampQuotient = leftDifference.RealValue / Fraction.minus(rightTimestamp, leftTimestamp).RealValue;
            }
            if (leftStaffEntry.parentMeasure.ParentStaffLine !== rightStaffEntry.parentMeasure.ParentStaffLine) {
                if (leftStaffEntry.parentMeasure.ParentStaffLine === staffLine) {
                    rightX = staffLine.PositionAndShape.Size.width;
                } else {
                    leftX = staffLine.PositionAndShape.RelativePosition.x;
                }
            }
            relative = new PointF2D(leftX + (rightX - leftX) * timestampQuotient, 0.0);
        }
        return relative;
    }

    protected getRelativeXPositionFromTimestamp(timestamp: Fraction): number {
        const numEntries: number = this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers.length;
        const index: number = this.graphicalMusicSheet.GetInterpolatedIndexInVerticalContainers(timestamp);
        const discreteIndex: number = Math.max(0, Math.min(Math.round(index), numEntries - 1));
        const gse: GraphicalStaffEntry = this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[discreteIndex].getFirstNonNullStaffEntry();
        const posX: number = gse.PositionAndShape.RelativePosition.x + gse.parentMeasure.PositionAndShape.RelativePosition.x;
        return posX;
    }

    protected calculatePageLabels(page: GraphicalMusicPage): void {
        // The PositionAndShape child elements of page need to be manually connected to the lyricist, composer, subtitle, etc.
        // because the page is only available now

        // For RenderSingleHorizontalStaffline we temporarily shrink pageWidth to the content width below, so the
        // page labels center over the actual content rather than over the ~32767 (SheetMaximumWidth) layout
        // width. Capture the layout width up front and restore it at the end of this method: pageWidth is the
        // MusicSystemBuilder's line-break threshold, so leaving it shrunk would make the NEXT calculate() wrongly
        // break the single horizontal staffline into multiple systems -- i.e. reCalculate() must stay idempotent.
        const layoutPageWidth: number = this.graphicalMusicSheet.ParentMusicSheet.pageWidth;

        // fix width of SVG, sheet and horizontal scroll bar being too long (~32767 = SheetMaximumWidth) for single line scores
        if (this.rules.RenderSingleHorizontalStaffline) {
            //page.PositionAndShape.BorderRight = page.PositionAndShape.Size.width + this.rules.PageRightMargin;
            page.PositionAndShape.calculateBoundingBox([GraphicalMeasure]); // ignore measures, whose bounding boxes somehow get messed up otherwise
            // note: the class, not its name: minified builds change class names, and give other classes the same name,
            //   e.g. GraphicalNote, GraphicalLabel, so their bounding boxes were ignored too
            // note: calculateBoundingBox by default changes measure.PositionAndShape.Size.width for some reason,
            //   inaccurate for RenderSingleHorizontalStaffline, e.g. the cursor type 3 that highlights the whole measure will get wrong width
            //   correct width was set previously via MusicSystemBuilder.setMeasureWidth().

            // limit SVG and scroll bar width so it's not ~32767 (SheetMaximumWidth):
            this.graphicalMusicSheet.ParentMusicSheet.pageWidth = page.PositionAndShape.Size.width;
            // page.PositionAndShape.BorderRight = page.PositionAndShape.Size.width; // doesn't seem to affect anything
        }

        let firstSystemAbsoluteTopMargin: number = 10;
        let lastSystemAbsoluteBottomMargin: number = -1;
        if (page.MusicSystems.length > 0) {
            const firstMusicSystem: MusicSystem = page.MusicSystems[0];
            firstSystemAbsoluteTopMargin = firstMusicSystem.PositionAndShape.RelativePosition.y + firstMusicSystem.PositionAndShape.BorderTop;
            const lastMusicSystem: MusicSystem = page.MusicSystems[page.MusicSystems.length - 1];
            lastSystemAbsoluteBottomMargin = lastMusicSystem.PositionAndShape.RelativePosition.y + lastMusicSystem.PositionAndShape.BorderBottom;
        }
        //const firstStaffLine: StaffLine = this.graphicalMusicSheet.MusicPages[0].MusicSystems[0].StaffLines[0];
        const title: GraphicalLabel = this.graphicalMusicSheet.Title;
        if (title && this.rules.RenderTitle) {
            title.PositionAndShape.Parent = page.PositionAndShape;
            //title.PositionAndShape.Parent = firstStaffLine.PositionAndShape;
            const relative: PointF2D = new PointF2D();
            relative.x = this.graphicalMusicSheet.ParentMusicSheet.pageWidth / 2;
            if (this.rules.RenderSingleHorizontalStaffline) {
                relative.x = Math.max(relative.x, title.PositionAndShape.Size.width);
            }
            //relative.x = firstStaffLine.PositionAndShape.RelativePosition.x + firstStaffLine.PositionAndShape.Size.width / 2; // half of first staffline width
            relative.y = this.rules.TitleTopDistance + this.rules.SheetTitleHeight;
            title.PositionAndShape.RelativePosition = relative;
            page.Labels.push(title);
        }
        if (this.graphicalMusicSheet.Subtitle && this.rules.RenderTitle && this.rules.RenderSubtitle) {
            const subtitle: GraphicalLabel = this.graphicalMusicSheet.Subtitle;
            // subtitle.PositionAndShape.Parent = firstStaffLine.PositionAndShape;
            subtitle.PositionAndShape.Parent = page.PositionAndShape;
            const relative: PointF2D = new PointF2D();
            relative.x = this.graphicalMusicSheet.ParentMusicSheet.pageWidth / 2;
            if (this.rules.RenderSingleHorizontalStaffline) {
                relative.x = title.PositionAndShape.RelativePosition.x; //Math.max(relative.x, title.PositionAndShape.Size.width);
            }
            //relative.x = firstStaffLine.PositionAndShape.RelativePosition.x + firstStaffLine.PositionAndShape.Size.width / 2; // half of first staffline width
            relative.y = this.subtitleRelativeY(subtitle);
            subtitle.PositionAndShape.RelativePosition = relative;
            page.Labels.push(subtitle);
        }
        for (const credit of this.graphicalMusicSheet.FirstPageCreditWords) {
            credit.PositionAndShape.Parent = page.PositionAndShape;
            const alignment: TextAlignmentEnum = credit.Label.textAlignment;
            let x: number = alignment === TextAlignmentEnum.RightTop ?
                this.graphicalMusicSheet.ParentMusicSheet.pageWidth - this.rules.PageRightMargin :
                alignment === TextAlignmentEnum.CenterTop ?
                    this.graphicalMusicSheet.ParentMusicSheet.pageWidth / 2 : this.rules.PageLeftMargin;
            if (this.rules.RenderSingleHorizontalStaffline) {
                x = Math.max(x, this.rules.PageLeftMargin - credit.PositionAndShape.BorderLeft);
            }
            credit.PositionAndShape.RelativePosition = new PointF2D(x, credit.PositionAndShape.RelativePosition.y);
            page.Labels.push(credit);
        }
        // Get the first system, first staffline skybottomcalculator
        // const topStaffline: StaffLine = page.MusicSystems[0].StaffLines[0];
        // const skyBottomLineCalculator: SkyBottomLineCalculator = topStaffline.SkyBottomLineCalculator;
        //   we don't need a skybottomcalculator currently, labels are put above system skyline anyways.
        const composer: GraphicalLabel = this.graphicalMusicSheet.Composer;
        let composerRelativeY: number;
        if (composer && this.rules.RenderComposer) {
            composer.PositionAndShape.Parent = page.PositionAndShape; // if using pageWidth. (which can currently be too wide) TODO fix pageWidth (#578)
            //composer.PositionAndShape.Parent = topStaffline.PositionAndShape; // if using firstStaffLine...width.
            //      y-collision problems, harder to y-align with lyrics
            composer.setLabelPositionAndShapeBorders();
            const relative: PointF2D = new PointF2D();
            //const firstStaffLineEndX: number = this.rules.PageLeftMargin + this.rules.SystemLeftMargin + this.rules.left
            //    firstStaffLine.PositionAndShape.RelativePosition.x + firstStaffLine.PositionAndShape.Size.width;
            //relative.x = Math.min(this.graphicalMusicSheet.ParentMusicSheet.pageWidth - this.rules.PageRightMargin,
            //  firstStaffLineEndX); // awkward with 2-bar score
            relative.x = this.graphicalMusicSheet.ParentMusicSheet.pageWidth - this.rules.PageRightMargin;
            // if (this.rules.RenderSingleHorizontalStaffline) {
            //     relative.x = page.PositionAndShape.BorderMarginLeft + title.PositionAndShape.Size.width * 2;
            // }
            //relative.x = firstStaffLine.PositionAndShape.Size.width;
            //when this is less, goes higher.
            //So 0 is top of the sheet, 22 or so is touching the music system margin

            relative.y = firstSystemAbsoluteTopMargin;
            //relative.y = - this.rules.SystemComposerDistance;
            //relative.y = -firstStaffLine.PositionAndShape.Size.height;
            // TODO only add measure label height if rendering labels and composer measure has label
            // TODO y-align with lyricist? which is harder if they have different bbox parents (page and firstStaffLine).
            // when the pageWidth gets fixed, we could use page as parent again.

            //Sufficient for now to just use the longest composer entry instead of bottom.
            //Otherwise we need to construct a 'bottom line' for the text block
            // const endX: number = topStaffline.PositionAndShape.BorderMarginRight;
            // const startX: number = endX - composer.PositionAndShape.Size.width;
            // const currentMin: number = skyBottomLineCalculator.getSkyLineMinInRange(startX, endX);

            relative.y -= this.rules.SystemComposerDistance;
            const lines: number = composer.TextLines?.length;
            if (lines > 1) { //Don't want to affect existing behavior. but this doesn't check bboxes for clip
                relative.y -= composer.PositionAndShape.BorderBottom * (lines - 1) / (lines);
            }
            //const newSkylineY: number = currentMin; // don't add composer label height to skyline
            //- firstSystemAbsoluteTopMargin - this.rules.SystemComposerDistance - composer.PositionAndShape.MarginSize.height;
            //skyBottomLineCalculator.updateSkyLineInRange(startX, endX, newSkylineY); // this can fix skyline for generateImages for some reason
            composerRelativeY = relative.y; // for lyricist label

            composer.PositionAndShape.RelativePosition = relative;
            page.Labels.push(composer);
        }
        const lyricist: GraphicalLabel = this.graphicalMusicSheet.Lyricist;
        if (lyricist && this.rules.RenderLyricist) {
            lyricist.PositionAndShape.Parent = page.PositionAndShape;
            lyricist.setLabelPositionAndShapeBorders();
            const relative: PointF2D = new PointF2D();
            relative.x = this.rules.PageLeftMargin;
            relative.y = firstSystemAbsoluteTopMargin;
            // const startX: number = topStaffline.PositionAndShape.BorderMarginLeft - relative.x;
            // const endX: number = startX + lyricist.PositionAndShape.Size.width;
            // const currentMin: number = skyBottomLineCalculator.getSkyLineMinInRange(startX, endX);

            relative.y -= this.rules.SystemLyricistDistance;
            relative.y += lyricist.PositionAndShape.BorderBottom;
            relative.y = Math.min(relative.y, composerRelativeY ?? Number.MAX_SAFE_INTEGER);
            // same height as composer label (at least not lower). ?? prevents undefined -> Math.min returns NaN

            //skyBottomLineCalculator.updateSkyLineInRange(startX, endX, currentMin - lyricist.PositionAndShape.MarginSize.height);
            //relative.y = Math.max(relative.y, composer.PositionAndShape.RelativePosition.y);
            lyricist.PositionAndShape.RelativePosition = relative;
            page.Labels.push(lyricist);
        }
        const copyright: GraphicalLabel = this.graphicalMusicSheet.Copyright;
        if (copyright && this.rules.RenderCopyright) {
            copyright.PositionAndShape.Parent = page.PositionAndShape;
            copyright.setLabelPositionAndShapeBorders();
            const relative: PointF2D = new PointF2D();
            relative.x = page.PositionAndShape.Size.width / 2;
            relative.y = lastSystemAbsoluteBottomMargin + this.rules.SheetCopyrightMargin;
            relative.y -= copyright.PositionAndShape.BorderTop;
            copyright.PositionAndShape.RelativePosition = relative;
            copyright.AnchoredToPageBottom = true; // below the last system: drawn only once the layout is complete (#1710)
            page.Labels.push(copyright);
        }
        // we need to do this again to not cut off the title for short scores:
        //   (and fix SVG and horizontal scroll bar width)
        if (this.rules.RenderSingleHorizontalStaffline) {
            //page.PositionAndShape.BorderRight = page.PositionAndShape.Size.width + this.rules.PageRightMargin;
            page.PositionAndShape.calculateBoundingBox([GraphicalMeasure]); // ignore measures, whose bounding boxes somehow get messed up otherwise
            // note: calculateBoundingBox by default changes measure.PositionAndShape.Size.width for some reason,
            //   inaccurate for RenderSingleHorizontalStaffline, e.g. the cursor type 3 that highlights the whole measure will get wrong width
            //   correct width was set previously via MusicSystemBuilder.setMeasureWidth().

            // limit SVG and scroll bar width so it's not ~32767 (SheetMaximumWidth):
            this.graphicalMusicSheet.ParentMusicSheet.pageWidth = page.PositionAndShape.Size.width;
            // page.PositionAndShape.BorderRight = page.PositionAndShape.Size.width; // doesn't seem to affect anything

            // Restore the layout (line-break) width so a subsequent reCalculate() lays the single staffline out
            // the same way (idempotent). The label positions computed above keep their content-centered values;
            // nothing after calculate() reads pageWidth (the backend sizes from page.Size.width).
            this.graphicalMusicSheet.ParentMusicSheet.pageWidth = layoutPageWidth;
        }
    }

    /** Subtitle position shared by drawing and first-page credit clearance. */
    private subtitleRelativeY(subtitle: GraphicalLabel): number {
        let y: number = this.rules.TitleTopDistance + this.rules.SheetTitleHeight +
            this.rules.SheetMinimumDistanceBetweenTitleAndSubtitle;
        const lines: number = subtitle.TextLines?.length;
        if (lines > 1) {
            y += subtitle.PositionAndShape.BorderBottom * (lines - 1) / lines;
        }
        return y;
    }

    protected createGraphicalTies(): void {
        // Start from the tie directions given in the MusicXML: setTieDirections() keeps a direction it set like one given,
        //   so the next calculation kept it, also when what it depends on had changed, e.g. the stem side after a transposition
        //   or a change of SetWantedStemDirectionByXml, or a voice drawn with RenderHiddenNotes that no longer is.
        for (const sourceMeasure of this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures) {
            for (const container of sourceMeasure.VerticalSourceStaffEntryContainers) {
                for (const staffEntry of container.StaffEntries) {
                    for (const voiceEntry of staffEntry?.VoiceEntries ?? []) {
                        for (const note of voiceEntry.Notes) {
                            for (const tie of note.NoteTies) {
                                tie.TieDirection = tie.TieDirectionXml;
                            }
                        }
                    }
                }
            }
        }
        for (let measureIndex: number = 0; measureIndex < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; measureIndex++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[measureIndex];
            for (let staffIndex: number = 0; staffIndex < sourceMeasure.CompleteNumberOfStaves; staffIndex++) {
                for (let j: number = 0; j < sourceMeasure.VerticalSourceStaffEntryContainers.length; j++) {
                    const sourceStaffEntry: SourceStaffEntry = sourceMeasure.VerticalSourceStaffEntryContainers[j].StaffEntries[staffIndex];
                    if (sourceStaffEntry) {
                        const startStaffEntry: GraphicalStaffEntry = this.graphicalMusicSheet.findGraphicalStaffEntryFromMeasureList(
                            staffIndex, measureIndex, sourceStaffEntry
                        );
                        if (startStaffEntry) {
                            startStaffEntry.GraphicalTies.length = 0; // don't duplicate ties when calling render() again
                            startStaffEntry.ties.length = 0;
                        }

                        for (let idx: number = 0, len: number = sourceStaffEntry.VoiceEntries.length; idx < len; ++idx) {
                            const voiceEntry: VoiceEntry = sourceStaffEntry.VoiceEntries[idx];
                            for (let idx2: number = 0, len2: number = voiceEntry.Notes.length; idx2 < len2; ++idx2) {
                                const note: Note = voiceEntry.Notes[idx2];
                                for (const tie of note.NoteTies) {
                                    if (note === CollectionUtil.getLastElement(tie.Notes)) {
                                        continue; // nothing to do on last note. don't create last tie twice.
                                    }
                                    this.handleTie(tie, startStaffEntry, staffIndex, measureIndex, tie.Notes.indexOf(note));
                                }
                            }
                        }
                        this.setTieDirections(startStaffEntry);
                    }
                }
            }
        }
    }

    /**
     * Creates the graphical ties of a tie from the given note onwards, one from each note to the next.
     * @param tie The tie.
     * @param startGraphicalStaffEntry The staff entry of the note.
     * @param staffIndex The index of the staff.
     * @param measureIndex The index of the measure.
     * @param startNoteIndex The index of the note in tie.Notes. The graphical ties before it were created with the earlier notes
     *   (createGraphicalTies() calls this for each note of a tie but the last), and would be drawn twice if created again.
     */
    private handleTie(tie: Tie, startGraphicalStaffEntry: GraphicalStaffEntry, staffIndex: number, measureIndex: number,
                      startNoteIndex: number): void {
        if (!startGraphicalStaffEntry) {
            // console.log('tie not found in measure number ' + measureIndex - 1);
            return;
        }
        startGraphicalStaffEntry.ties.push(tie);

        let startGse: GraphicalStaffEntry = startGraphicalStaffEntry;
        let startNote: GraphicalNote = undefined;
        let endGse: GraphicalStaffEntry = undefined;
        let endNote: GraphicalNote = undefined;
        for (let i: number = startNoteIndex + 1; i < tie.Notes.length; i++) {
            startNote = startGse.findTieGraphicalNoteFromNote(tie.Notes[i - 1]);
            endGse = this.graphicalMusicSheet.GetGraphicalFromSourceStaffEntry(tie.Notes[i].ParentStaffEntry);
            if (!endGse) {
                continue;
            }
            endNote = endGse.findTieGraphicalNoteFromNote(tie.Notes[i]);
            if (startNote !== undefined && endNote !== undefined && endGse) {
                if (!startNote.sourceNote.isVisible() || !endNote.sourceNote.isVisible()) {
                    continue;
                }
                const substitutedNote: boolean = startNote.sourceNote !== tie.Notes[i - 1] || endNote.sourceNote !== tie.Notes[i];
                if (substitutedNote && startNote.sourceNote.NoteTies.some(otherTie =>
                    otherTie !== tie && otherTie.Type === tie.Type && endNote.sourceNote.NoteTies.includes(otherTie))) {
                    // A hidden voice shares these visible noteheads, whose own tie already connects them.
                    // Check all memberships: a technique endpoint can also start a sustain.
                    continue;
                }
                const graphicalTie: GraphicalTie = this.createGraphicalTie(tie, startGse, endGse, startNote, endNote);
                startGse.GraphicalTies.push(graphicalTie);
                if (this.staffEntriesWithGraphicalTies.indexOf(startGse) >= 0) {
                    this.staffEntriesWithGraphicalTies.push(startGse);
                }
            }
            startGse = endGse;
        }
    }

    private setTieDirections(staffEntry: GraphicalStaffEntry): void {
        if (!staffEntry) {
            return;
        }
        const ties: Tie[] = staffEntry.ties;
        if (ties.length === 1) {
            const tie: Tie = ties[0];
            if (tie.TieDirection === PlacementEnum.NotYetDefined) {
                const note: Note = tie.Notes[0];
                const voiceEntry: VoiceEntry = note.ParentVoiceEntry;
                const voiceId: number = voiceEntry.ParentVoice.VoiceId;
                const hasStem: boolean = note.TypeLength?.RealValue < 1 && voiceEntry.StemDirectionXml !== StemDirectionType.None;
                // Where another voice is drawn in the measure on the staff, i.e. the same scope as for the stems
                //   (calculateStemDirectionFromVoices()) and slurs (GraphicalSlur.calculatePlacement()):
                const otherVoicePresent: boolean = this.otherVoicePresentInMeasure(voiceEntry, true);
                // put ties of second voices (e.g. 2 for right hand, 6 left hand) below by default
                //   TODO could be more precise but also more complex by checking lower notes, other notes, etc.
                //   Not where the voice is alone in the measure, e.g. a left hand numbered 6, or voice 2 in a measure without
                //   voice 1: there its ties curve away from the stem like those of any single voice (left to Vexflow),
                //   not below the stem of a stem-down note. Nor where the voice is laid out without the voice above it, which
                //   is hidden (see isLeftOutOfLayout()).
                if ((voiceId === 2 || voiceId === 6) && otherVoicePresent && !this.leftOutVoicePresentInMeasure(voiceEntry)) {
                    tie.TieDirection = PlacementEnum.Below;
                } else if (hasStem && otherVoicePresent) {
                    // Where two parts share a staff, a tie curves on its stem side, away from the other part: upwards in
                    //   the upper part, downwards in the lower (#1141). Left to Vexflow, it curved away from the stem, i.e.
                    //   a tie of a stem-up note in the upper part curved down into the other part, e.g. Schumann's
                    //   Träumerei m.12, where it then read as a tie between the other part's notes. (A note without a stem,
                    //   e.g. a whole note, has no stem side: Vexflow still decides.)
                    if (voiceEntry.StemDirection === StemDirectionType.Up) {
                        tie.TieDirection = PlacementEnum.Above;
                    } else if (voiceEntry.StemDirection === StemDirectionType.Down) {
                        tie.TieDirection = PlacementEnum.Below;
                    }
                }
            }
        }
        if (ties.length > 1) {
            let highestNote: Note = undefined;
            for (const gseTie of ties) {
                const tieNote: Note = gseTie.Notes[0];
                if (!highestNote || tieNote.Pitch.getHalfTone() > highestNote.Pitch.getHalfTone()) {
                    highestNote = tieNote;
                }
            }
            for (const gseTie of ties) {
                if (gseTie.TieDirection === PlacementEnum.NotYetDefined) { // only set/change if not already set by xml
                    if (gseTie.Notes[0] === highestNote) {
                        gseTie.TieDirection = PlacementEnum.Above;
                    } else {
                        gseTie.TieDirection = PlacementEnum.Below;
                    }
                }
            }
        }
    }

    private createAccidentalCalculators(): AccidentalCalculator[] {
        const accidentalCalculators: AccidentalCalculator[] = [];
        const firstSourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.getFirstSourceMeasure();
        if (firstSourceMeasure) {
            const transposeHalftones: number = this.graphicalMusicSheet.ParentMusicSheet.Transpose;
            for (let i: number = 0; i < firstSourceMeasure.CompleteNumberOfStaves; i++) {
                const accidentalCalculator: AccidentalCalculator = new AccidentalCalculator();
                accidentalCalculators.push(accidentalCalculator);
                accidentalCalculator.Transpose = transposeHalftones;
                if (firstSourceMeasure.FirstInstructionsStaffEntries[i]) {
                    for (let idx: number = 0, len: number = firstSourceMeasure.FirstInstructionsStaffEntries[i].Instructions.length; idx < len; ++idx) {
                        const abstractNotationInstruction: AbstractNotationInstruction = firstSourceMeasure.FirstInstructionsStaffEntries[i].Instructions[idx];
                        if (abstractNotationInstruction instanceof KeyInstruction) {
                            // Create a new KeyInstruction using keyTypeOriginal to ensure correct starting point (#1383)
                            // This ensures that when transpose=0, we get the original key (e.g., C major)
                            // rather than a previously transposed key (e.g., Db major from transpose=1)
                            const originalKey: KeyInstruction = <KeyInstruction>abstractNotationInstruction;
                            const key: KeyInstruction = new KeyInstruction(originalKey.Parent, originalKey.keyTypeOriginal, originalKey.Mode);
                            // Then transpose if needed (skip percussion instruments)
                            const staff: Staff = this.graphicalMusicSheet.ParentMusicSheet.Staves[i];
                            const transposeCalculator: ITransposeCalculator = this.rules.TransposeCalculator;
                            if (transposeHalftones !== 0 &&
                                staff?.ParentInstrument?.MidiInstrumentId !== MidiInstrument.Percussion &&
                                transposeCalculator) {
                                transposeCalculator.transposeKey(key, transposeHalftones);
                            }
                            accidentalCalculator.ActiveKeyInstruction = key;
                        }
                    }
                }
            }
        }
        return accidentalCalculators;
    }

    private calculateVerticalContainersList(): void {
        const numberOfEntries: number = this.graphicalMusicSheet.MeasureList[0].length;
        for (let i: number = 0; i < this.graphicalMusicSheet.MeasureList.length; i++) {
            for (let j: number = 0; j < numberOfEntries; j++) {
                const measure: GraphicalMeasure = this.graphicalMusicSheet.MeasureList[i][j];
                if (!measure) {
                    continue;
                }
                for (let idx: number = 0, len: number = measure.staffEntries.length; idx < len; ++idx) {
                    const graphicalStaffEntry: GraphicalStaffEntry = measure.staffEntries[idx];
                    const verticalContainer: VerticalGraphicalStaffEntryContainer =
                        this.graphicalMusicSheet.getOrCreateVerticalContainer(graphicalStaffEntry.getAbsoluteTimestamp());
                    if (verticalContainer) {
                        verticalContainer.StaffEntries[j] = graphicalStaffEntry;
                        graphicalStaffEntry.parentVerticalContainer = verticalContainer;
                    }
                }
            }
        }
    }

    private setIndicesToVerticalGraphicalContainers(): void {
        for (let i: number = 0; i < this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers.length; i++) {
            this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[i].Index = i;
        }
    }

    /** How many measures from a <staff-size> change on get a variant in the old size (GraphicalMeasure.StaffScaleAlternative).
     *  A system started before the change breaks after this many (see MusicSystemBuilder). */
    private static readonly StaffScaleVariantMeasures: number = 16;

    /**
     * The scale of the staff scale variant (GraphicalMeasure.StaffScaleAlternative) for each source measure and staff, or
     * undefined where none is created. Variants are for the measures after a <staff-size> change that can still be in a
     * system started before it.
     */
    private getStaffScaleVariantScales(): number[][] {
        const musicSheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;
        const result: number[][] = musicSheet.SourceMeasures.map((): number[] => undefined);
        if (!this.rules.StaffSizeFromXML || this.rules.FixedMeasureWidth) {
            return result;
        }
        musicSheet.Staves.forEach((staff: Staff, staffIndex: number): void => {
            if (!staff.usesStaffSizeXMLChanges(this.rules)) {
                return;
            }
            let changeIndex: number = undefined;
            let scaleBefore: number = undefined;
            let previousScale: number = staff.getEffectiveScale(this.rules, 0);
            for (let index: number = 1; index < musicSheet.SourceMeasures.length; index++) {
                const scale: number = staff.getEffectiveScale(this.rules, index);
                if (scale !== previousScale) {
                    changeIndex = index;
                    scaleBefore = previousScale;
                }
                previousScale = scale;
                if (changeIndex !== undefined && index - changeIndex < MusicSheetCalculator.StaffScaleVariantMeasures) {
                    result[index] = result[index] ?? [];
                    result[index][staffIndex] = scaleBefore;
                }
            }
        });
        return result;
    }

    /**
     * Creates a measure a second time in the given staff scale (GraphicalMeasure.StaffScaleAlternative). It works on copies
     * of the creation state, so the measure created after it sees the state unchanged. Not for TAB staves, which
     * getStaffScaleVariantScales() skips (Staff.usesStaffSizeXMLChanges()).
     */
    private createStaffScaleVariant(sourceMeasure: SourceMeasure, openTuplets: Tuplet[], openBeams: Beam[],
                                    accidentalCalculator: AccidentalCalculator, activeClefs: ClefInstruction[],
                                    openOctaveShifts: OctaveShiftParams[], openLyricWords: LyricWord[], staffIndex: number,
                                    staffEntryLinks: StaffEntryLink[], staffScale: number): GraphicalMeasure {
        const graphicalLyricWords: GraphicalLyricWord[] = this.graphicalLyricWords.slice();
        const lyricEntries: GraphicalLyricEntry[][] =
            graphicalLyricWords.map((word: GraphicalLyricWord): GraphicalLyricEntry[] => word.GraphicalLyricsEntries.slice());
        const variant: GraphicalMeasure = this.createGraphicalMeasure(
            sourceMeasure, openTuplets.slice(), openBeams.slice(), accidentalCalculator.clone(), activeClefs.slice(),
            openOctaveShifts.slice(), openLyricWords.slice(), staffIndex, staffEntryLinks.slice(), staffScale
        );
        // The variant must not add its syllables to the open words.
        graphicalLyricWords.forEach((word: GraphicalLyricWord, index: number): void => {
            word.GraphicalLyricsEntries = lyricEntries[index];
        });
        this.graphicalLyricWords = graphicalLyricWords; // the measure created next fills the same lyric words
        if (variant) {
            variant.IsStaffScaleVariant = true;
        }
        return variant;
    }

    /** The measures in the measure list that have a GraphicalMeasure.StaffScaleAlternative. */
    protected getMeasuresWithStaffScaleAlternative(): GraphicalMeasure[] {
        return this.graphicalMusicSheet.MeasureList.flatMap((measures: GraphicalMeasure[]): GraphicalMeasure[] =>
            measures.filter((measure: GraphicalMeasure): boolean => measure?.StaffScaleAlternative !== undefined));
    }

    /** Lays out the staff entries of the staff scale variants, like handleStaffEntries(). */
    private handleStaffScaleVariants(): void {
        for (const measure of this.getMeasuresWithStaffScaleAlternative()) {
            const variant: GraphicalMeasure = measure.StaffScaleAlternative;
            const staffIndex: number = this.graphicalMusicSheet.MeasureList[measure.parentSourceMeasure.measureListIndex].indexOf(measure);
            this.layoutMeasureStaffEntries(variant, staffIndex);
        }
    }

    /**
     * Puts a measure into the measure list in place of its GraphicalMeasure.StaffScaleAlternative, and its staff entries,
     * notes and lyrics into the vertical containers, note map and lyric words. The caller creates the ties again.
     */
    protected activateStaffScaleAlternative(measure: GraphicalMeasure): void {
        const replaced: GraphicalMeasure = measure.StaffScaleAlternative;
        const sourceMeasure: SourceMeasure = measure.parentSourceMeasure;
        const verticalMeasures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[sourceMeasure.measureListIndex];
        const staffIndex: number = verticalMeasures.indexOf(replaced);
        if (staffIndex < 0) {
            return; // already in the list
        }
        verticalMeasures[staffIndex] = measure;
        if (sourceMeasure.VerticalMeasureList?.[staffIndex] === replaced) {
            sourceMeasure.VerticalMeasureList[staffIndex] = measure;
        }
        for (const staffEntry of measure.staffEntries) {
            const container: VerticalGraphicalStaffEntryContainer =
                this.graphicalMusicSheet.getOrCreateVerticalContainer(staffEntry.getAbsoluteTimestamp());
            if (container) {
                container.StaffEntries[staffIndex] = staffEntry;
                staffEntry.parentVerticalContainer = container;
            }
            for (const gve of staffEntry.graphicalVoiceEntries) {
                for (const note of gve.notes) {
                    for (const sourceNote of note.RepresentedSourceNotes ?? [note.sourceNote]) {
                        if (sourceNote?.NoteToGraphicalNoteObjectId !== undefined) {
                            // under the note's id, so the map doesn't grow with each render
                            this.rules.replaceGraphicalNoteInNoteMap(sourceNote, note);
                        } else if (sourceNote) {
                            this.rules.addGraphicalNoteToNoteMap(sourceNote, note);
                        }
                    }
                }
            }
            const replacedEntry: GraphicalStaffEntry = replaced.staffEntries.find(
                (entry: GraphicalStaffEntry): boolean => entry.sourceStaffEntry === staffEntry.sourceStaffEntry);
            for (const lyricEntry of staffEntry.LyricsEntries) {
                const replacedLyric: GraphicalLyricEntry = replacedEntry?.LyricsEntries.find(
                    (entry: GraphicalLyricEntry): boolean => entry.LyricsEntry === lyricEntry.LyricsEntry);
                const word: GraphicalLyricWord = replacedLyric?.ParentLyricWord;
                if (word) {
                    lyricEntry.ParentLyricWord = word;
                    const index: number = word.GraphicalLyricsEntries.indexOf(replacedLyric);
                    if (index >= 0) {
                        word.GraphicalLyricsEntries[index] = lyricEntry;
                    }
                }
            }
        }
    }

    /** Puts every measure that the system builder replaced by its staff scale variant back into the measure list, and
     *  clears the variants' stafflines, also outside the draw range (see applyStaffScaleVariants()).
     */
    private restoreStaffScaleVariants(): void {
        for (const verticalMeasures of this.graphicalMusicSheet.MeasureList) {
            for (const measure of verticalMeasures) {
                if (measure?.IsStaffScaleVariant) {
                    this.activateStaffScaleAlternative(measure.StaffScaleAlternative);
                }
            }
        }
        for (const measure of this.getMeasuresWithStaffScaleAlternative()) {
            measure.StaffScaleAlternative.ParentStaffLine = undefined;
        }
    }

    /**
     * Puts the staff scale variants that the system builder chose into the measure list, formats their vertical measures,
     * and creates the ties again.
     */
    private applyStaffScaleVariants(): void {
        let changed: boolean = false;
        this.graphicalMusicSheet.MeasureList.forEach((verticalMeasures: GraphicalMeasure[], index: number): void => {
            const variants: GraphicalMeasure[] = verticalMeasures.map((measure: GraphicalMeasure): GraphicalMeasure =>
                measure?.StaffScaleAlternative?.IsStaffScaleVariant && measure.StaffScaleAlternative.ParentStaffLine ?
                    measure.StaffScaleAlternative : undefined).filter((variant: GraphicalMeasure): boolean => variant !== undefined);
            for (const variant of variants) {
                this.activateStaffScaleAlternative(variant);
                changed = true;
            }
            if (variants.length > 0 || this.staffScaleColumnsLaidOut.has(index)) {
                // Keep the width the builder chose; this re-layout only formats the notes.
                const widths: number[] = verticalMeasures.map((measure: GraphicalMeasure): number => measure?.minimumStaffEntriesWidth);
                this.calculateMeasureXLayout(verticalMeasures); // formatMeasures() uses this formatting
                verticalMeasures.forEach((measure: GraphicalMeasure, staff: number): void => {
                    if (measure) {
                        measure.minimumStaffEntriesWidth = widths[staff];
                    }
                });
            }
        });
        this.staffScaleColumnsLaidOut.clear();
        if (changed) {
            this.createGraphicalTies();
        }
    }

    /** Saves the state that the minimum width of a vertical measure carries to the next one (see calculateXLayout()). */
    protected saveMeasureWidthCarryState(): IMeasureWidthCarryState {
        return { lyrics: new Map<Staff, number[]>(), chords: new Map<Staff, number[]>() };
    }

    /** Restores the state saved by saveMeasureWidthCarryState(). */
    protected restoreMeasureWidthCarryState(state: IMeasureWidthCarryState): void {
        return;
    }

    private createGraphicalMeasuresForSourceMeasure(sourceMeasure: SourceMeasure, accidentalCalculators: AccidentalCalculator[],
                                                    openLyricWords: LyricWord[],
                                                    openOctaveShifts: OctaveShiftParams[], activeClefs: ClefInstruction[],
                                                    staffScaleVariantScales: number[] = undefined): GraphicalMeasure[] {
        this.initGraphicalMeasuresCreation();
        const verticalMeasureList: GraphicalMeasure[] = []; // (VexFlowMeasure, extends GraphicalMeasure)
        const openBeams: Beam[] = [];
        const openTuplets: Tuplet[] = [];
        const staffEntryLinks: StaffEntryLink[] = [];
        let restInAllGraphicalMeasures: boolean = true;
        for (let staffIndex: number = 0; staffIndex < sourceMeasure.CompleteNumberOfStaves; staffIndex++) {
            // the variant in the old size comes first, on copies of the state (see createStaffScaleVariant())
            const variantScale: number = staffScaleVariantScales?.[staffIndex];
            const variant: GraphicalMeasure = variantScale === undefined ? undefined : this.createStaffScaleVariant(
                sourceMeasure, openTuplets, openBeams, accidentalCalculators[staffIndex], activeClefs, openOctaveShifts,
                openLyricWords, staffIndex, staffEntryLinks, variantScale
            );
            const measure: GraphicalMeasure = this.createGraphicalMeasure( // (VexFlowMeasure)
                sourceMeasure, openTuplets, openBeams,
                accidentalCalculators[staffIndex], activeClefs, openOctaveShifts, openLyricWords, staffIndex, staffEntryLinks
            );
            if (variant && measure) {
                measure.StaffScaleAlternative = variant;
                variant.StaffScaleAlternative = measure;
            }
            restInAllGraphicalMeasures = restInAllGraphicalMeasures && measure.hasOnlyRests;
            verticalMeasureList.push(measure);
        }
        sourceMeasure.allRests = restInAllGraphicalMeasures;
        sourceMeasure.VerticalMeasureList = verticalMeasureList; // much easier way to link sourceMeasure to graphicalMeasures than Dictionary
        //this.graphicalMusicSheet.sourceToGraphicalMeasureLinks.setValue(sourceMeasure, verticalMeasureList); // overwrites entries because:
        //this.graphicalMusicSheet.sourceToGraphicalMeasureLinks[sourceMeasure] = verticalMeasureList; // can't use SourceMeasure as key.
        // to save the reference by dictionary we would need two Dictionaries, id -> sourceMeasure and id -> GraphicalMeasure.
        return verticalMeasureList;
    }

    /**
     * Returns the octave shift active at the given timestamp in a staff: the measure's open one (started in an earlier measure)
     * if the timestamp lies within it, otherwise one of the measure's own octave shifts, or undefined if none is active.
     */
    private getActiveOctaveShift(absoluteTimestamp: Fraction, openOctaveShift: OctaveShiftParams, octaveShifts: MultiExpression[]): OctaveShift {
        if (openOctaveShift &&
            openOctaveShift.getAbsoluteStartTimestamp.lte(absoluteTimestamp) &&
            absoluteTimestamp.lte(openOctaveShift.getAbsoluteEndTimestamp) &&
            openOctaveShift.getOpenOctaveShift.Type !== OctaveEnum.NONE) {
            return openOctaveShift.getOpenOctaveShift;
        }
        // check for existing octave shifts outside openOctaveShifts
        for (const octaveShift of octaveShifts) {
            let targetOctaveShift: OctaveShift;
            if (octaveShift.OctaveShiftStart) {
                targetOctaveShift = octaveShift.OctaveShiftStart;
            } else if (octaveShift.OctaveShiftEnd) {
                targetOctaveShift = octaveShift.OctaveShiftEnd;
            }
            if (targetOctaveShift?.ParentStartMultiExpression?.AbsoluteTimestamp.lte(absoluteTimestamp) &&
                !targetOctaveShift.ParentEndMultiExpression?.AbsoluteTimestamp.lt(absoluteTimestamp)) {
                return targetOctaveShift;
            }
        }
        return undefined;
    }

    private keyForGraphicalMeasure(instruction: KeyInstruction, measure: GraphicalMeasure): KeyInstruction {
        // Always start from the source spelling so repeated transposition can return to zero (#1383).
        const key: KeyInstruction = new KeyInstruction(instruction.Parent, instruction.keyTypeOriginal, instruction.Mode);
        const transposeHalftones: number = measure.getTransposedHalftones();
        const transposeCalculator: ITransposeCalculator = this.rules.TransposeCalculator;
        if (transposeHalftones !== 0 && transposeCalculator === undefined) {
            log.info("[OSMD] transpose requested, but TransposeCalculator undefined. Use osmd.TransposeCalculator = new TransposeCalculator()");
        }
        if (transposeHalftones !== 0 &&
            measure.ParentStaff.ParentInstrument.MidiInstrumentId !== MidiInstrument.Percussion &&
            transposeCalculator) {
            transposeCalculator.transposeKey(key, transposeHalftones);
        }
        return key;
    }

    private createGraphicalMeasure(sourceMeasure: SourceMeasure, openTuplets: Tuplet[], openBeams: Beam[],
                                   accidentalCalculator: AccidentalCalculator, activeClefs: ClefInstruction[],
                                   openOctaveShifts: OctaveShiftParams[], openLyricWords: LyricWord[], staffIndex: number,
                                   staffEntryLinks: StaffEntryLink[], staffScale: number = undefined): GraphicalMeasure {
        const staff: Staff = this.graphicalMusicSheet.ParentMusicSheet.getStaffFromIndex(staffIndex);
        let measure: GraphicalMeasure = undefined;
        if (activeClefs[staffIndex].ClefType === ClefEnum.TAB || staff.isTab) {
            staff.isTab = true;
            measure = this.rules.SymbolFactory.createTabStaffMeasure(sourceMeasure, staff);
        } else if (sourceMeasure.multipleRestMeasures && this.rules.RenderMultipleRestMeasures) {
            measure = this.rules.SymbolFactory.createMultiRestMeasure(sourceMeasure, staff);
        } else if (sourceMeasure.multipleRestMeasureNumber > 1) {
            return undefined; // don't need to create a graphical measure that is within a multiple rest measure
        } else if (staffScale !== undefined) {
            measure = this.rules.SymbolFactory.createGraphicalMeasure(sourceMeasure, staff, false, staffScale);
        } else {
            measure = this.rules.SymbolFactory.createGraphicalMeasure(sourceMeasure, staff);
        }
        measure.hasError = sourceMeasure.getErrorInMeasure(staffIndex);
        // check for key instruction changes
        if (sourceMeasure.FirstInstructionsStaffEntries[staffIndex]) {
            for (let idx: number = 0, len: number = sourceMeasure.FirstInstructionsStaffEntries[staffIndex].Instructions.length; idx < len; ++idx) {
                const instruction: AbstractNotationInstruction = sourceMeasure.FirstInstructionsStaffEntries[staffIndex].Instructions[idx];
                if (instruction instanceof KeyInstruction) {
                    accidentalCalculator.ActiveKeyInstruction = this.keyForGraphicalMeasure(instruction, measure);
                }
            }
        }
        // check for octave shifts
        const octaveShifts: MultiExpression[] = [];
        for (let idx: number = 0, len: number = sourceMeasure.StaffLinkedExpressions[staffIndex].length; idx < len; ++idx) {
            const multiExpression: MultiExpression = sourceMeasure.StaffLinkedExpressions[staffIndex][idx];
            let targetOctaveShift: OctaveShift;
            if (multiExpression.OctaveShiftStart) {
                targetOctaveShift = multiExpression.OctaveShiftStart;
            } else if (multiExpression.OctaveShiftEnd) {
                // also check for octave shift that is ending here but starting in earlier measure, see test_octaveshift_notes_shifted_octave_shift_end.musicxml
                targetOctaveShift = multiExpression.OctaveShiftEnd;
            }
            if (targetOctaveShift) {
                octaveShifts.push(multiExpression);
                const openOctaveShift: OctaveShift = targetOctaveShift;
                let absoluteEnd: Fraction = openOctaveShift?.ParentEndMultiExpression?.AbsoluteTimestamp;
                if (!openOctaveShift?.ParentEndMultiExpression) {
                    const measureEndTimestamp: Fraction = Fraction.plus(sourceMeasure.AbsoluteTimestamp, sourceMeasure.Duration);
                    absoluteEnd = measureEndTimestamp;
                    // TODO better handling if end expression missing
                    // old comment:
                    // TODO check if octaveshift end exists, otherwise set to last measure end. only necessary if xml was cut manually and is incomplete
                }
                openOctaveShifts[staffIndex] = new OctaveShiftParams(
                    openOctaveShift, openOctaveShift.ParentStartMultiExpression.AbsoluteTimestamp,
                    //openOctaveShift, multiExpression?.AbsoluteTimestamp,
                    absoluteEnd
                );
            }
        }
        /** grace notes after their main note (VoiceEntry.GraceAfterMainNote), handled after all other entries of the measure, see below */
        const graceEntriesAfterMainNote: {
            voiceEntry: VoiceEntry; graphicalStaffEntry: GraphicalStaffEntry; sourceStaffEntry: SourceStaffEntry; linkedNotes: Note[];
        }[] = [];
        const drawAsWholeMeasureRest: boolean = this.rules.DrawRestOnlyMeasuresAsWholeMeasureRest &&
            this.isRestOnlyMeasureFilledByRests(sourceMeasure, staffIndex);
        let wholeMeasureRestCreated: boolean = false;
        let wholeMeasureRestNote: GraphicalNote;
        // create GraphicalStaffEntries - always check for possible null Entry
        for (let entryIndex: number = 0; entryIndex < sourceMeasure.VerticalSourceStaffEntryContainers.length; entryIndex++) {
            const sourceStaffEntry: SourceStaffEntry = sourceMeasure.VerticalSourceStaffEntryContainers[entryIndex].StaffEntries[staffIndex];
            // is there a SourceStaffEntry at this Index
            if (drawAsWholeMeasureRest && wholeMeasureRestCreated && sourceStaffEntry &&
                sourceStaffEntry.ChordContainers.length === 0 && sourceStaffEntry.Instructions.length === 0) {
                continue; // the replaced rest has no chord symbols or instructions to draw here
            }
            if (sourceStaffEntry) {
                // a SourceStaffEntry exists
                const laidOutVoiceEntries: VoiceEntry[] = this.voiceEntriesToLayOut(sourceStaffEntry);
                if (laidOutVoiceEntries.length === 0 && sourceStaffEntry.VoiceEntries.length > 0) {
                    continue; // only voices left out of the layout start here (hidden, see isLeftOutOfLayout()): as if they weren't there
                }
                // is there an inStaff ClefInstruction? -> update activeClef
                for (let idx: number = 0, len: number = sourceStaffEntry.Instructions.length; idx < len; ++idx) {
                    const abstractNotationInstruction: AbstractNotationInstruction = sourceStaffEntry.Instructions[idx];
                    if (abstractNotationInstruction instanceof ClefInstruction && activeClefs[staffIndex]?.ClefType !== ClefEnum.TAB) {
                        // if activeClef is TAB, changing it can make the current/next tab measure look like a classical measure. See #1592
                        activeClefs[staffIndex] = <ClefInstruction>abstractNotationInstruction;
                    }
                }
                // create new GraphicalStaffEntry
                const graphicalStaffEntry: GraphicalStaffEntry = this.rules.SymbolFactory.createStaffEntry(sourceStaffEntry, measure);
                if (entryIndex < measure.staffEntries.length) {
                    // a GraphicalStaffEntry has been inserted already at this Index (from Tie)
                    measure.addGraphicalStaffEntryAtTimestamp(graphicalStaffEntry);
                } else {
                    measure.addGraphicalStaffEntry(graphicalStaffEntry);
                }

                const linkedNotes: Note[] = [];
                if (sourceStaffEntry.Link) {
                    sourceStaffEntry.findLinkedNotes(linkedNotes);
                    this.handleStaffEntryLink(graphicalStaffEntry, staffEntryLinks);
                }
                // check for possible OctaveShift
                let activeOctaveShift: OctaveShift = this.getActiveOctaveShift(sourceStaffEntry.AbsoluteTimestamp, openOctaveShifts[staffIndex], octaveShifts);
                let octaveShiftValue: OctaveEnum = activeOctaveShift?.Type ?? OctaveEnum.NONE;
                for (const instruction of sourceStaffEntry.Instructions) {
                    if (instruction instanceof KeyInstruction) {
                        const key: KeyInstruction = this.keyForGraphicalMeasure(instruction, measure);
                        this.rules.SymbolFactory.createInStaffKey(
                            graphicalStaffEntry, key, accidentalCalculator.ActiveKeyInstruction, activeClefs[staffIndex]);
                        accidentalCalculator.ActiveKeyInstruction = key;
                    }
                }
                // for each visible Voice create the corresponding GraphicalNotes
                for (let idx: number = 0, len: number = sourceStaffEntry.VoiceEntries.length; idx < len; ++idx) {
                    const voiceEntry: VoiceEntry = sourceStaffEntry.VoiceEntries[idx];
                    if (!laidOutVoiceEntries.includes(voiceEntry)) {
                        continue; // its voice is left out of the layout, see voiceEntriesToLayOut()
                    }
                    if (voiceEntry.GraceAfterMainNote) {
                        graceEntriesAfterMainNote.push({ voiceEntry, graphicalStaffEntry, sourceStaffEntry, linkedNotes });
                        continue; // handled after all other entries of the measure, see below
                    }
                    // When an octave shift stop falls between grace notes at the same timestamp,
                    // turn off the shift for VoiceEntries parsed after the stop.
                    if (octaveShiftValue !== OctaveEnum.NONE && activeOctaveShift &&
                        activeOctaveShift.endVoiceEntryIndex > 0 && // without this, last note in bracket is drawn an octave too high
                        activeOctaveShift.ParentEndMultiExpression?.AbsoluteTimestamp.Equals(sourceStaffEntry.AbsoluteTimestamp) &&
                        idx >= activeOctaveShift.endVoiceEntryIndex) {
                        octaveShiftValue = OctaveEnum.NONE;
                        activeOctaveShift = undefined;
                    }
                    if (drawAsWholeMeasureRest && wholeMeasureRestCreated) {
                        continue; // the first rest is drawn as the whole-measure rest. The staff entry stays for its chord symbols.
                    }
                    // Normal Notes...
                    octaveShiftValue = this.handleVoiceEntry(
                        voiceEntry, graphicalStaffEntry,
                        accidentalCalculator, openLyricWords,
                        activeClefs[staffIndex], openTuplets,
                        openBeams, octaveShiftValue, staffIndex,
                        linkedNotes, sourceStaffEntry
                    );
                    if (drawAsWholeMeasureRest && graphicalStaffEntry.graphicalVoiceEntries.length > 0) {
                        // only the drawn length changes: the source rests keep their length and time
                        for (const graphicalNote of CollectionUtil.getLastElement(graphicalStaffEntry.graphicalVoiceEntries).notes) {
                            graphicalNote.graphicalNoteLength = sourceMeasure.ActiveTimeSignature.clone();
                            graphicalNote.numberOfDots = 0;
                            wholeMeasureRestNote = graphicalNote;
                        }
                        wholeMeasureRestCreated = true;
                    }
                }
                this.handleLyricsOfLeftOutVoices(sourceStaffEntry, laidOutVoiceEntries, graphicalStaffEntry, openLyricWords);
                // SourceStaffEntry has inStaff ClefInstruction -> create graphical clef
                for (const instruction of sourceStaffEntry.Instructions) {
                    if (instruction instanceof ClefInstruction) {
                        this.rules.SymbolFactory.createInStaffClef(
                            graphicalStaffEntry, instruction as ClefInstruction
                        );
                        break;
                    }
                }
                if (this.rules.RenderChordSymbols && sourceStaffEntry.ChordContainers?.length > 0) {
                    sourceStaffEntry.ParentStaff.ParentInstrument.HasChordSymbols = true;
                    this.rules.SymbolFactory.createChordSymbols(
                        sourceStaffEntry,
                        graphicalStaffEntry,
                        accidentalCalculator.ActiveKeyInstruction,
                        this.graphicalMusicSheet.ParentMusicSheet.Transpose);
                }
            }
        }

        if (wholeMeasureRestNote) {
            wholeMeasureRestNote.RepresentedSourceNotes = [];
            // The drawn rest represents the replaced rests in the public note-to-graphical-note mapping too.
            for (const container of sourceMeasure.VerticalSourceStaffEntryContainers) {
                for (const voiceEntry of container.StaffEntries[staffIndex]?.VoiceEntries ?? []) {
                    for (const note of voiceEntry.Notes) {
                        wholeMeasureRestNote.RepresentedSourceNotes.push(note);
                        if (note !== wholeMeasureRestNote.sourceNote) {
                            this.rules.addGraphicalNoteToNoteMap(note, wholeMeasureRestNote);
                        }
                    }
                }
            }
        }

        // Grace notes after their main note (e.g. a Nachschlag ending a trill, VoiceEntry.GraceAfterMainNote) share the main note's
        //   staff entry (see InstrumentReader.attachGraceNotesAfterMainNote), but are drawn right of it, where the main note ends.
        //   They are handled after all other entries of the measure, so that accidentals, an in-staff clef change and octave shifts
        //   apply to them as at that later position, as when they still had their own staff entry there.
        let indexAfterMainNote: number = 0;
        for (let i: number = 0; i < graceEntriesAfterMainNote.length; i++) {
            const { voiceEntry, graphicalStaffEntry, sourceStaffEntry, linkedNotes }: typeof graceEntriesAfterMainNote[0] = graceEntriesAfterMainNote[i];
            // the index among the grace notes after the same main note: the index they had in their own staff entry
            indexAfterMainNote = i > 0 && graceEntriesAfterMainNote[i - 1].sourceStaffEntry === sourceStaffEntry ? indexAfterMainNote + 1 : 0;
            // where the grace notes are drawn: at the end of the main note (the longest note of the staff entry)
            const drawnTimestamp: Fraction = Fraction.plus(sourceStaffEntry.AbsoluteTimestamp, sourceStaffEntry.calculateMaxNoteLength(false));
            const activeOctaveShift: OctaveShift = this.getActiveOctaveShift(drawnTimestamp, openOctaveShifts[staffIndex], octaveShifts);
            let octaveShiftValue: OctaveEnum = activeOctaveShift?.Type ?? OctaveEnum.NONE;
            // an octave shift stop between the grace notes ends the shift for the grace notes after it (see above)
            if (activeOctaveShift && activeOctaveShift.endVoiceEntryIndex > 0 &&
                activeOctaveShift.ParentEndMultiExpression?.AbsoluteTimestamp.Equals(drawnTimestamp) &&
                indexAfterMainNote >= activeOctaveShift.endVoiceEntryIndex) {
                octaveShiftValue = OctaveEnum.NONE;
            }
            this.handleVoiceEntry(
                voiceEntry, graphicalStaffEntry,
                accidentalCalculator, openLyricWords,
                activeClefs[staffIndex], openTuplets,
                openBeams, octaveShiftValue, staffIndex,
                linkedNotes, sourceStaffEntry
            );
        }

        accidentalCalculator.doCalculationsAtEndOfMeasure();
        this.updateActiveClefAtMeasureEnd(sourceMeasure, staffIndex, activeClefs);
        for (let idx: number = 0, len: number = sourceMeasure.StaffLinkedExpressions[staffIndex].length; idx < len; ++idx) {
            const multiExpression: MultiExpression = sourceMeasure.StaffLinkedExpressions[staffIndex][idx];
            if (multiExpression.OctaveShiftEnd !== undefined && openOctaveShifts[staffIndex] !== undefined &&
                multiExpression.OctaveShiftEnd === openOctaveShifts[staffIndex].getOpenOctaveShift) {
                    openOctaveShifts[staffIndex] = undefined;
            }
        }
        // check wantedStemDirections of beam notes at end of measure (e.g. for beam with grace notes)
        for (const staffEntry of measure.staffEntries) {
            for (const voiceEntry of staffEntry.graphicalVoiceEntries) {
                this.setBeamNotesWantedStemDirections(voiceEntry.parentVoiceEntry);
            }
        }
        // if there are no staffEntries in this measure, create a rest for the whole measure:
        // check OSMDOptions.fillEmptyMeasuresWithWholeRest
        if (this.rules.FillEmptyMeasuresWithWholeRest >= 1) { // fill measures with no notes given with whole rests, visible (1) or invisible (2)
            if (measure.staffEntries.length === 0) {
                const sourceStaffEntry: SourceStaffEntry = new SourceStaffEntry(
                    new VerticalSourceStaffEntryContainer(measure.parentSourceMeasure,
                                                          measure.parentSourceMeasure.AbsoluteTimestamp,
                                                          measure.parentSourceMeasure.CompleteNumberOfStaves),
                    staff);
                if (staff.Voices.length === 0) {
                    const newVoice: Voice = new Voice(measure.ParentStaff.ParentInstrument, -1);
                    // this is problematic because we don't know the MusicXML voice ids and how many voices with which ids will be created after this.
                    //   but it should only happen when the first measure of the piece is empty.
                    staff.Voices.push(newVoice);
                }
                // the rest of the staff's first voice that is laid out: a hidden voice's rest wouldn't be drawn (see isLeftOutOfLayout())
                const restVoice: Voice = staff.Voices.find((voice: Voice): boolean => !this.isLeftOutOfLayout(voice)) ?? staff.Voices[0];
                const voiceEntry: VoiceEntry = new VoiceEntry(new Fraction(0, 1), restVoice, sourceStaffEntry);
                let duration: Fraction = sourceMeasure.Duration;
                if (duration.RealValue === 0) {
                    duration = sourceMeasure.ActiveTimeSignature.clone();
                }
                const note: Note = new Note(voiceEntry, sourceStaffEntry, duration, undefined, sourceMeasure, true);
                note.IsWholeMeasureRest = true; // there may be a more elegant solution
                note.PrintObject = this.rules.FillEmptyMeasuresWithWholeRest === FillEmptyMeasuresWithWholeRests.YesVisible;
                  // don't display whole rest that wasn't given in XML, only for layout/voice completion
                voiceEntry.Notes.push(note);
                const graphicalStaffEntry: GraphicalStaffEntry = this.rules.SymbolFactory.createStaffEntry(sourceStaffEntry, measure);
                measure.addGraphicalStaffEntry(graphicalStaffEntry);
                graphicalStaffEntry.relInMeasureTimestamp = voiceEntry.Timestamp;
                const gve: GraphicalVoiceEntry = this.rules.SymbolFactory.createVoiceEntry(voiceEntry, graphicalStaffEntry);
                graphicalStaffEntry.graphicalVoiceEntries.push(gve);
                const graphicalNote: GraphicalNote = this.rules.SymbolFactory.createNote(
                    note,
                    gve,
                    new ClefInstruction(),
                    OctaveEnum.NONE,
                    this.rules);
                this.stafflineNoteCalculator.trackNote(graphicalNote);
                gve.notes.push(graphicalNote);
            }
        }

        measure.hasOnlyRests = true;
        //if staff entries empty, loop will not start. so true is valid
        for (const graphicalStaffEntry of measure.staffEntries) {
            //Loop until we get just one false
            measure.hasOnlyRests = graphicalStaffEntry.hasOnlyRests();
            if (!measure.hasOnlyRests) {
                break;
            }
        }

        return measure;
    }

    /** Whether the staff's measure only has visible rests of one voice that fill the whole measure (e.g. four quarter rests in 4/4),
     * see OSMDOptions.drawRestOnlyMeasuresAsWholeMeasureRest. Not for pickup measures, tuplets, grace notes, rests with a fermata
     * or other marks or a given position, or an in-measure clef or key change, which are drawn as written.
     */
    private isRestOnlyMeasureFilledByRests(sourceMeasure: SourceMeasure, staffIndex: number): boolean {
        if (sourceMeasure.Duration.RealValue !== sourceMeasure.ActiveTimeSignature.RealValue) {
            return false;
        }
        let voice: Voice;
        let restLength: Fraction = new Fraction(0, 1);
        for (const container of sourceMeasure.VerticalSourceStaffEntryContainers) {
            const staffEntry: SourceStaffEntry = container.StaffEntries[staffIndex];
            if (!staffEntry) {
                continue;
            }
            if (staffEntry.Link ||
                staffEntry.Instructions.some(instruction => instruction instanceof ClefInstruction || instruction instanceof KeyInstruction)) {
                return false;
            }
            for (const voiceEntry of staffEntry.VoiceEntries) {
                if (voiceEntry.IsGrace || (voice && voice !== voiceEntry.ParentVoice)) {
                    return false;
                }
                // what a rest carries (e.g. a fermata) would be lost with the rest
                if (voiceEntry.Articulations.length > 0 || voiceEntry.TechnicalInstructions.length > 0 || voiceEntry.OrnamentContainer ||
                    voiceEntry.Arpeggio) {
                    return false;
                }
                voice = voiceEntry.ParentVoice;
                for (const note of voiceEntry.Notes) {
                    // a rest with a given vertical position (display-step) is not a measure rest
                    if (!note.isRest() || !note.PrintObject || note.Pitch || note.NoteTuplet || note.NoteBeam) {
                        return false;
                    }
                    restLength = Fraction.plus(restLength, note.Length);
                }
            }
        }
        return restLength.RealValue === sourceMeasure.ActiveTimeSignature.RealValue;
    }

    /** Makes a clef change at the end of the measure (for the next measure) the staff's active clef. */
    private updateActiveClefAtMeasureEnd(sourceMeasure: SourceMeasure, staffIndex: number, activeClefs: ClefInstruction[]): void {
        const lastStaffEntry: SourceStaffEntry = sourceMeasure.LastInstructionsStaffEntries[staffIndex];
        if (!lastStaffEntry) {
            return;
        }
        for (const instruction of lastStaffEntry.Instructions) {
            // a TAB staff keeps its clef, see #1592
            if (instruction instanceof ClefInstruction && activeClefs[staffIndex]?.ClefType !== ClefEnum.TAB) {
                activeClefs[staffIndex] = instruction;
            }
        }
    }

    private checkNoteForAccidental(graphicalNote: GraphicalNote, accidentalCalculator: AccidentalCalculator, activeClef: ClefInstruction,
                                   octaveEnum: OctaveEnum): void {
        let pitch: Pitch = graphicalNote.sourceNote.Pitch;
        const transposeHalftones: number = graphicalNote.parentVoiceEntry.parentStaffEntry.parentMeasure.getTransposedHalftones();
        if (transposeHalftones !== 0 && graphicalNote.sourceNote.ParentStaffEntry.ParentStaff.ParentInstrument.MidiInstrumentId !== MidiInstrument.Percussion) {
            pitch = graphicalNote.Transpose(
                accidentalCalculator.ActiveKeyInstruction, activeClef, transposeHalftones, octaveEnum
            );
            graphicalNote.sourceNote.TransposedPitch = pitch;
        } else {
            // Clear any previously set TransposedPitch when not transposing,
            // to avoid stale state affecting accidental calculation (#1383)
            graphicalNote.sourceNote.TransposedPitch = undefined;
        }
        graphicalNote.sourceNote.halfTone = pitch.getHalfTone();
        // A note of a hidden voice (see Voice.isHiddenInShownInstrument()) gets no accidental, and doesn't alter the notes after it
        //   in the measure: the visible notes draw the accidentals they need, e.g. the alto the sharp drawn at the hidden soprano.
        if (!graphicalNote.sourceNote.ParentVoiceEntry.ParentVoice.isHiddenInShownInstrument()) {
            accidentalCalculator.checkAccidental(graphicalNote, pitch);
        }
    }

    // private createStaffEntryForTieNote(measure: StaffMeasure, absoluteTimestamp: Fraction, openTie: Tie): GraphicalStaffEntry {
    //     let graphicalStaffEntry: GraphicalStaffEntry;
    //     graphicalStaffEntry = this.rules.SymbolFactory.createStaffEntry(openTie.Start.ParentStaffEntry, measure);
    //     graphicalStaffEntry.relInMeasureTimestamp = Fraction.minus(absoluteTimestamp, measure.parentSourceMeasure.AbsoluteTimestamp);
    //     this.resetYPositionForLeadSheet(graphicalStaffEntry.PositionAndShape);
    //     measure.addGraphicalStaffEntryAtTimestamp(graphicalStaffEntry);
    //     return graphicalStaffEntry;
    // }

    private handleStaffEntries(staffIsPercussionArray: Array<boolean>): void {
        for (let idx: number = 0, len: number = this.graphicalMusicSheet.MeasureList.length; idx < len; ++idx) {
            const measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[idx];
            for (let idx2: number = 0, len2: number = measures.length; idx2 < len2; ++idx2) {
                const measure: GraphicalMeasure = measures[idx2];
                if (!measure) {
                    continue;
                }
                const staff: Staff = measure.ParentStaff;
                if (staffIsPercussionArray[idx2]) {
                    // undo the one-line layout of a previous calculation, in case the rules changed (setOptions(), updateGraphic())
                    staff.StafflineCount = staff.xmlStafflineCount ?? 5;
                }
                //This property is active...
                if (this.rules.PercussionOneLineCutoff > 0 && !this.rules.PercussionUseCajon2NoteSystem) {
                    //We have a percussion clef, check to see if this property applies...
                    if (staffIsPercussionArray[idx2]) {
                        const keepsXmlLines: boolean = staff.xmlStafflineCount !== undefined && this.rules.PercussionKeepXMLStafflineCount;
                        if (!keepsXmlLines &&
                            this.stafflineNoteCalculator.getStafflineUniquePositionCount(idx2) < this.rules.PercussionOneLineCutoff) {
                            staff.StafflineCount = 1;
                        }
                    }
                }
                this.layoutMeasureStaffEntries(measure, idx2);
            }
        }
    }

    /** Lays out the staff entries of a measure and finishes its creation (graphicalMeasureCreatedCalculations()). */
    private layoutMeasureStaffEntries(measure: GraphicalMeasure, staffIndex: number): void {
        for (const graphicalStaffEntry of measure.staffEntries) {
            if (graphicalStaffEntry.parentMeasure !== undefined
                && graphicalStaffEntry.graphicalVoiceEntries.length > 0
                && graphicalStaffEntry.graphicalVoiceEntries[0].notes.length > 0) {
                this.layoutVoiceEntries(graphicalStaffEntry, staffIndex);
                this.layoutStaffEntry(graphicalStaffEntry);
            }
        }
        this.graphicalMeasureCreatedCalculations(measure);
    }

    protected calculateSkyBottomLines(): void {
        // override
    }

    /** Reserves skyline space for measure-repeat counts. */
    /** Reserves the room of the beams between staves in the sky and bottom lines (see VexFlowMeasure.reserveCrossStaffBeamSpace()). */
    protected reserveSkyBottomLinesForCrossStaffBeams(): void {
        // implemented in VexFlowMusicSheetCalculator
    }

    protected reserveSkylineForMeasureRepeats(): void {
        // override
    }

    /**
     * Re-adjust the x positioning of expressions.
     */
    protected calculateExpressionAlignements(): void {
        // override
    }

    // does nothing for now, because layoutBeams() is an empty method
    // private calculateBeams(): void {
    //     for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
    //         const musicSystem: MusicSystem = this.musicSystems[idx2];
    //         for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
    //             const staffLine: StaffLine = musicSystem.StaffLines[idx3];
    //             for (let idx4: number = 0, len4: number = staffLine.Measures.length; idx4 < len4; ++idx4) {
    //                 const measure: GraphicalMeasure = staffLine.Measures[idx4];
    //                 for (let idx5: number = 0, len5: number = measure.staffEntries.length; idx5 < len5; ++idx5) {
    //                     const staffEntry: GraphicalStaffEntry = measure.staffEntries[idx5];
    //                     this.layoutBeams(staffEntry);
    //                 }
    //             }
    //         }
    //     }
    // }

    private calculateStaffEntryArticulationMarks(): void {
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const system: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = system.StaffLines.length; idx3 < len3; ++idx3) {
                const line: StaffLine = system.StaffLines[idx3];
                for (let idx4: number = 0, len4: number = line.Measures.length; idx4 < len4; ++idx4) {
                    const measure: GraphicalMeasure = line.Measures[idx4];
                    for (let idx5: number = 0, len5: number = measure.staffEntries.length; idx5 < len5; ++idx5) {
                        const graphicalStaffEntry: GraphicalStaffEntry = measure.staffEntries[idx5];
                        for (let idx6: number = 0, len6: number = graphicalStaffEntry.sourceStaffEntry.VoiceEntries.length; idx6 < len6; ++idx6) {
                            const voiceEntry: VoiceEntry = graphicalStaffEntry.sourceStaffEntry.VoiceEntries[idx6];
                            if (voiceEntry.Articulations.length > 0) {
                                this.layoutArticulationMarks(voiceEntry.Articulations, voiceEntry, graphicalStaffEntry);
                            }
                        }
                    }
                }
            }
        }
    }

    private calculateOrnaments(): void {
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const system: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = system.StaffLines.length; idx3 < len3; ++idx3) {
                const line: StaffLine = system.StaffLines[idx3];
                for (let idx4: number = 0, len4: number = line.Measures.length; idx4 < len4; ++idx4) {
                    const measure: GraphicalMeasure = line.Measures[idx4];
                    for (let idx5: number = 0, len5: number = measure.staffEntries.length; idx5 < len5; ++idx5) {
                        const graphicalStaffEntry: GraphicalStaffEntry = measure.staffEntries[idx5];
                        for (let idx6: number = 0, len6: number = graphicalStaffEntry.sourceStaffEntry.VoiceEntries.length; idx6 < len6; ++idx6) {
                            const voiceEntry: VoiceEntry = graphicalStaffEntry.sourceStaffEntry.VoiceEntries[idx6];
                            if (voiceEntry.OrnamentContainer) {
                                if (voiceEntry.hasTie() && !graphicalStaffEntry.relInMeasureTimestamp.Equals(voiceEntry.Timestamp)) {
                                    continue;
                                }
                                this.layoutOrnament(voiceEntry.OrnamentContainer, voiceEntry, graphicalStaffEntry);
                                if (!(this.staffEntriesWithOrnaments.indexOf(graphicalStaffEntry) !== -1)) {
                                    this.staffEntriesWithOrnaments.push(graphicalStaffEntry);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    /**
     * Where a fingering goes: above or below its note as the MusicXML's placement attribute says (if FingeringPositionFromXML),
     * else as FingeringPosition says, which for AboveOrBelow is above in the upper staff of an instrument, below in the others.
     * So e.g. in a piano's lower staff, the right hand's fingerings can go above, the left hand's below.
     */
    private getFingeringPlacement(measure: GraphicalMeasure, fingering: TechnicalInstruction): PlacementEnum {
        if (fingering.placement === PlacementEnum.Above || fingering.placement === PlacementEnum.Below) {
            return fingering.placement; // (only set if FingeringPositionFromXML, see ArticulationReader.createTechnicalInstruction())
        }
        let placement: PlacementEnum = this.rules.FingeringPosition;
        if (placement === PlacementEnum.NotYetDefined || placement === PlacementEnum.AboveOrBelow) {
            placement = measure.isUpperStaffOfInstrument() ? PlacementEnum.Above : PlacementEnum.Below;
        }
        return placement;
    }

    /**
     * Creates the labels of the fingerings above or below the notes (GraphicalStaffEntry.FingeringEntries), or removes
     * the ones of the layout before when they aren't drawn anymore (EngravingRules.RenderFingerings off, e.g. by
     * osmd.setOptions({drawFingerings: false}) after a render), or are drawn left or right of the notes instead.
     */
    public calculateFingerings(): void {
        if (!this.rules.RenderFingerings || this.rules.FingeringPosition === PlacementEnum.Left ||
            this.rules.FingeringPosition === PlacementEnum.Right) {
            for (const system of this.musicSystems) {
                for (const line of system.StaffLines) {
                    for (const measure of line.Measures) {
                        for (const gse of measure.staffEntries) {
                            if (gse.FingeringEntries.length > 0) {
                                gse.FingeringEntries = [];
                            }
                        }
                    }
                }
            }
            return;
        }
        for (const system of this.musicSystems) {
            for (const line of system.StaffLines) {
                for (const measure of line.Measures) {
                    if (measure.isTabMeasure && !this.rules.TabFingeringsRendered) {
                        continue; // don't duplicate fingerings into tab measures. tab notes are already
                    }
                    for (const gse of measure.staffEntries) {
                        gse.FingeringEntries = [];
                        if (measure.NotesAreAbbreviated) {
                            continue; // Fingerings belong to notes replaced by the repeat sign.
                        }
                        const staffEntryPositionX: number = gse.PositionAndShape.RelativePosition.x +
                            measure.PositionAndShape.RelativePosition.x;
                        const fingerings: TechnicalInstruction[] = [];
                        // the x of each fingering (relative to the staff line, like staffEntryPositionX): the centre of the column of note
                        //   heads its note is drawn in (GraphicalVoiceEntry.noteHeadsCenterX), not the staff entry's x, which is the middle of
                        //   the voice entry reaching the farthest right (e.g. moved aside from another voice's notes, or with a flag). So a
                        //   fingering follows its note, and the fingerings of a chord, or of voices drawn in one column, stand in one column,
                        //   also where a second displaces a note head beside the others.
                        const fingeringPositionsX: Map<TechnicalInstruction, number> = new Map<TechnicalInstruction, number>();
                        for (const voiceEntry of gse.graphicalVoiceEntries) {
                            if (voiceEntry.parentVoiceEntry.IsGrace) {
                                continue;
                            }
                            const positionX: number = voiceEntry.noteHeadsCenterX === undefined ? staffEntryPositionX :
                                staffEntryPositionX + voiceEntry.PositionAndShape.RelativePosition.x + voiceEntry.noteHeadsCenterX;
                            // Sibelius: can have multiple fingerings per note, so we need to check voice entry instructions, not note.Fingering
                            for (const instruction of voiceEntry.parentVoiceEntry.TechnicalInstructions) {
                                if (instruction.type === TechnicalInstructionType.Fingering) {
                                    fingerings.push(instruction);
                                    fingeringPositionsX.set(instruction, positionX);
                                }
                            }
                            // for (const note of voiceEntry.notes) {
                            //     const sourceNote: Note = note.sourceNote;
                            //     if (sourceNote.Fingering && !sourceNote.IsGraceNote) {
                            //         fingerings.push(sourceNote.Fingering);
                            //     }
                            // }
                        }
                        // the fingerings above and those below are stacked separately, each group from the staff outward
                        const placements: PlacementEnum[] = fingerings.map((fingering: TechnicalInstruction) =>
                            this.getFingeringPlacement(measure, fingering));
                        for (const placement of new Set(placements)) {
                            const placed: TechnicalInstruction[] = fingerings.filter((fingering: TechnicalInstruction, index: number) =>
                                placements[index] === placement);
                            this.placeFingerings(placed, placement, fingeringPositionsX, gse, line);
                        }
                    }
                }
            }
        }
    }

    /**
     * Places the fingerings of a staff entry that go on one side of the staff (see getFingeringPlacement()) as labels, stacked from
     * the notes outward on the sky or bottom line, and adds them to the staff entry's FingeringEntries.
     * @param fingerings the fingerings on that side, in XML order
     * @param positionsX the x of each fingering, relative to the staff line (see calculateFingerings())
     */
    private placeFingerings(fingerings: TechnicalInstruction[], placement: PlacementEnum, positionsX: Map<TechnicalInstruction, number>,
                            gse: GraphicalStaffEntry, line: StaffLine): void {
        const skybottomcalculator: SkyBottomLineCalculator = line.SkyBottomLineCalculator;
        if (fingerings.length > 1) {
            // const isBulkFingering: boolean = fingerings.last().sourceNote === fingerings[0].sourceNote;
            //   // bulk fingering = more than one fingering per note given in MusicXML. (some programs export like this sometimes)
            // console.log("isBulkFingering: " + isBulkFingering);
            const distinctPitchedNotes: boolean = fingerings.every(
                (fingering: TechnicalInstruction, index: number) => fingering.sourceNote?.Pitch !== undefined &&
                    fingerings.findIndex((other: TechnicalInstruction) => other.sourceNote === fingering.sourceNote) === index);
            if (distinctPitchedNotes) {
                // stack fingerings in the pitch order of their notes, mirroring the chord (lowest note's fingering at the bottom).
                //   sorting handles notes collected from multiple voices, which are not necessarily in pitch order.
                fingerings.sort((a: TechnicalInstruction, b: TechnicalInstruction) =>
                    a.sourceNote.Pitch.getHalfTone() - b.sourceNote.Pitch.getHalfTone());
                if (placement === PlacementEnum.Below) {
                    fingerings.reverse();
                }
            } else {
                // fallback for bulk fingerings (multiple per note) or unpitched notes: keep XML order, with heuristics
                if (placement === PlacementEnum.Below) {
                    fingerings.reverse();
                }
                let topNote: Note;
                for (const gve of gse.graphicalVoiceEntries) {
                    for (const note of gve.notes) {
                        if (!topNote || note.sourceNote.Pitch?.getHalfTone() > topNote.Pitch?.getHalfTone()) {
                            topNote = note.sourceNote;
                        }
                    }
                }
                if (fingerings[0].sourceNote === topNote && placement === PlacementEnum.Above) {
                    // || fingerings[0].sourceNote === topNote && placement === PlacementEnum.Below && isBulkFingering // doesn't seem necessary
                    fingerings.reverse();
                }
            }
        }
        // the edges (away from the staff) of the fingerings placed so far, as written into the sky/bottom line
        const fingeringEdges: number[] = [];
        for (const fingering of fingerings) {
            const positionX: number = positionsX.get(fingering);
            const alignment: TextAlignmentEnum =
                placement === PlacementEnum.Above ? TextAlignmentEnum.CenterBottom : TextAlignmentEnum.CenterTop;
            const label: Label = new Label(fingering.value, alignment);
            const gLabel: GraphicalLabel = new GraphicalLabel(
                label, this.rules.FingeringTextSize * line.Scale, label.textAlignment, this.rules, line.PositionAndShape);
            gLabel.SVGClass = "osmd-fingering";
            if (fingering.fontFamily) {
                label.fontFamily = fingering.fontFamily;
            }
            // before reading the skyline in the label's margin box: a new label has no borders (a range of no width)
            gLabel.setLabelPositionAndShapeBorders();
            const marginLeft: number = positionX + gLabel.PositionAndShape.BorderMarginLeft;
            const marginRight: number = positionX + gLabel.PositionAndShape.BorderMarginRight;
            // (the read also takes the sample after the margin box, which reaches the stem at the right of
            //   a note head with its stem up, see getSkyLineMinInRange())
            let skybottomFurthest: number = undefined;
            if (placement === PlacementEnum.Above) {
                skybottomFurthest = skybottomcalculator.getSkyLineMinInRange(marginLeft, marginRight);
            } else {
                skybottomFurthest = skybottomcalculator.getBottomLineMaxInRange(marginLeft, marginRight);
            }
            // stacked on a fingering placed before (the sky/bottom line under the label is its edge), e.g. in the column of a
            //   chord: at the stacking distance, else at the distance to the notes, like the first fingering of each column
            const stacked: boolean = fingeringEdges.includes(skybottomFurthest);
            let yShift: number = 0;
            if (!stacked) {
                yShift += this.rules.FingeringOffsetY;
                if (placement === PlacementEnum.Above) {
                    yShift += 0.1; // above fingerings are a bit closer to the notes than below ones for some reason
                }
            } else {
                yShift += this.rules.FingeringPaddingY;
            }
            if (placement === PlacementEnum.Above) {
                yShift *= -1;
            }
            gLabel.PositionAndShape.RelativePosition.y += skybottomFurthest + yShift * line.Scale;
            gLabel.PositionAndShape.RelativePosition.x = positionX;
            gLabel.PositionAndShape.calculateBoundingBox();
            gLabel.sourceNote = fingering.sourceNote;
            gse.FingeringEntries.push(gLabel);
            const start: number = gLabel.PositionAndShape.RelativePosition.x + gLabel.PositionAndShape.BorderLeft;
            //start -= line.PositionAndShape.RelativePosition.x;
            const end: number = start - gLabel.PositionAndShape.BorderLeft + gLabel.PositionAndShape.BorderRight;
            if (placement === PlacementEnum.Above) {
                const top: number = gLabel.PositionAndShape.RelativePosition.y + gLabel.PositionAndShape.BorderTop; // BorderMarginTop too much
                skybottomcalculator.updateSkyLineInRange(start, end, top);
                fingeringEdges.push(top);
            } else if (placement === PlacementEnum.Below) {
                const bottom: number = gLabel.PositionAndShape.RelativePosition.y + gLabel.PositionAndShape.BorderBottom;
                skybottomcalculator.updateBottomLineInRange(start, end, bottom);
                fingeringEdges.push(bottom);
            }
        }
    }

    private optimizeRestPlacement(): void {
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const system: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = system.StaffLines.length; idx3 < len3; ++idx3) {
                const line: StaffLine = system.StaffLines[idx3];
                for (let idx4: number = 0, len4: number = line.Measures.length; idx4 < len4; ++idx4) {
                    const measure: GraphicalMeasure = line.Measures[idx4];
                    for (let idx5: number = 0, len5: number = measure.staffEntries.length; idx5 < len5; ++idx5) {
                        const graphicalStaffEntry: GraphicalStaffEntry = measure.staffEntries[idx5];
                        this.optimizeRestNotePlacement(graphicalStaffEntry, measure);
                    }
                }
            }
        }
    }

    private calculateTwoRestNotesPlacementWithCollisionDetection(graphicalStaffEntry: GraphicalStaffEntry): void {
        const firstRestNote: GraphicalNote = graphicalStaffEntry.graphicalVoiceEntries[0].notes[0];
        const secondRestNote: GraphicalNote = graphicalStaffEntry.graphicalVoiceEntries[1].notes[0];
        secondRestNote.PositionAndShape.RelativePosition = new PointF2D(0.0, 2.5);
        graphicalStaffEntry.PositionAndShape.calculateAbsolutePositionsRecursiveWithoutTopelement();
        firstRestNote.PositionAndShape.computeNonOverlappingPositionWithMargin(
            graphicalStaffEntry.PositionAndShape, ColDirEnum.Up,
            new PointF2D(0.0, secondRestNote.PositionAndShape.RelativePosition.y)
        );
        const relative: PointF2D = firstRestNote.PositionAndShape.RelativePosition;
        relative.y -= 1.0;
        firstRestNote.PositionAndShape.RelativePosition = relative;
        graphicalStaffEntry.PositionAndShape.calculateBoundingBox();
    }

    private calculateRestNotePlacementWithCollisionDetectionFromGraphicalNote(graphicalStaffEntry: GraphicalStaffEntry): void {
        let restNote: GraphicalNote;
        let graphicalNotes: GraphicalNote[];
        if (graphicalStaffEntry.graphicalVoiceEntries[0].notes[0].sourceNote.isRest()) {
            restNote = graphicalStaffEntry.graphicalVoiceEntries[0].notes[0];
            graphicalNotes = graphicalStaffEntry.graphicalVoiceEntries[1].notes;
        } else {
            graphicalNotes = graphicalStaffEntry.graphicalVoiceEntries[0].notes;
            restNote = graphicalStaffEntry.graphicalVoiceEntries[1].notes[0];
        }
        //restNote.parallelVoiceEntryNotes = graphicalNotes; // TODO maybe save potentially colliding notes, check them in VexFlowConverter.StaveNote
        let collision: boolean = false;
        graphicalStaffEntry.PositionAndShape.calculateAbsolutePositionsRecursiveWithoutTopelement();
        for (let idx: number = 0, len: number = graphicalNotes.length; idx < len; ++idx) {
            const graphicalNote: GraphicalNote = graphicalNotes[idx];
            if (restNote.PositionAndShape.marginCollisionDetection(graphicalNote.PositionAndShape)) {
                // TODO bounding box of graphical note isn't set correctly yet.
                // we could do manual collision checking here
                collision = true;
                break;
            }
        }
        if (collision) {
            if (restNote.sourceNote.ParentVoiceEntry.ParentVoice instanceof LinkedVoice) {
                const bottomBorder: number = graphicalNotes[0].PositionAndShape.BorderMarginBottom + graphicalNotes[0].PositionAndShape.RelativePosition.y;
                restNote.PositionAndShape.RelativePosition = new PointF2D(0.0, bottomBorder - restNote.PositionAndShape.BorderMarginTop + 0.5);
            } else {
                const last: GraphicalNote = graphicalNotes[graphicalNotes.length - 1];
                const topBorder: number = last.PositionAndShape.BorderMarginTop + last.PositionAndShape.RelativePosition.y;
                if (graphicalNotes[0].sourceNote.ParentVoiceEntry.ParentVoice instanceof LinkedVoice) {
                    restNote.PositionAndShape.RelativePosition = new PointF2D(0.0, topBorder - restNote.PositionAndShape.BorderMarginBottom - 0.5);
                } else {
                    const bottomBorder: number = graphicalNotes[0].PositionAndShape.BorderMarginBottom + graphicalNotes[0].PositionAndShape.RelativePosition.y;
                    if (bottomBorder < 2.0) {
                        restNote.PositionAndShape.RelativePosition = new PointF2D(0.0, bottomBorder - restNote.PositionAndShape.BorderMarginTop + 0.5);
                    } else {
                        restNote.PositionAndShape.RelativePosition = new PointF2D(0.0, topBorder - restNote.PositionAndShape.BorderMarginBottom - 0.0);
                    }
                }
            }
        }
        graphicalStaffEntry.PositionAndShape.calculateBoundingBox();
    }

    private calculateTieCurves(): void {
        for (const musicSystem of this.musicSystems) {
            for (const staffLine of musicSystem.StaffLines) {
                for (const measure of staffLine.Measures) {
                    for (const staffEntry of measure.staffEntries) {
                        for (const graphicalTie of staffEntry.GraphicalTies) {
                            if (graphicalTie.StartNote !== undefined && graphicalTie.StartNote.parentVoiceEntry.parentStaffEntry === staffEntry) {
                                const tieIsAtSystemBreak: boolean = (
                                    graphicalTie.StartNote.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine !==
                                    graphicalTie.EndNote.parentVoiceEntry.parentStaffEntry.parentMeasure.ParentStaffLine
                                );
                                this.layoutGraphicalTie(graphicalTie, tieIsAtSystemBreak, measure.ParentStaff.isTab);
                            }
                        }
                        if (!measure.ParentStaff.isTab) {
                            for (const graphicalVoiceEntry of staffEntry.graphicalVoiceEntries) {
                                for (const graphicalNote of graphicalVoiceEntry.notes) {
                                    if (graphicalNote.sourceNote.TieStopWithoutStartDirection !== undefined) {
                                        this.layoutTieWithoutStartNote(graphicalNote);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    private calculateLyricsPosition(): void {
        const lyricStaffEntriesMap: Map<StaffLine, GraphicalStaffEntry[]> = new Map<StaffLine, GraphicalStaffEntry[]>();
        // sort the lyriceVerseNumbers for every Instrument that has Lyrics
        for (let idx: number = 0, len: number = this.graphicalMusicSheet.ParentMusicSheet.Instruments.length; idx < len; ++idx) {
            const instrument: Instrument = this.graphicalMusicSheet.ParentMusicSheet.Instruments[idx];
            if (instrument.HasLyrics && instrument.LyricVersesNumbers.length > 0) {
                instrument.LyricVersesNumbers.sort();
            }
        }
        // first calc lyrics text positions
        for (let idx2: number = 0, len2: number = this.musicSystems.length; idx2 < len2; ++idx2) {
            const musicSystem: MusicSystem = this.musicSystems[idx2];
            for (let idx3: number = 0, len3: number = musicSystem.StaffLines.length; idx3 < len3; ++idx3) {
                const staffLine: StaffLine = musicSystem.StaffLines[idx3];
                const lyricsStaffEntries: GraphicalStaffEntry[] =
                    this.calculateSingleStaffLineLyricsPosition(staffLine, staffLine.ParentStaff.ParentInstrument.LyricVersesNumbers);
                lyricStaffEntriesMap.set(staffLine, lyricsStaffEntries);
            }
        }
        // then fill in the lyric word dashes and lyrics extends/underscores, once per staff line.
        //   Only after all lyrics are positioned: the dashes of a word continued in the next system take the y of its next syllable.
        for (const lyricsStaffEntries of lyricStaffEntriesMap.values()) {
            this.calculateLyricsExtendsAndDashes(lyricsStaffEntries);
        }
    }

    /**
     * This method calculates the dashes within the syllables of a LyricWord
     * @param lyricEntry
     */
    private calculateSingleLyricWord(lyricEntry: GraphicalLyricEntry): void {
        // const skyBottomLineCalculator: SkyBottomLineCalculator = new SkyBottomLineCalculator (this.rules);
        const graphicalLyricWord: GraphicalLyricWord = lyricEntry.ParentLyricWord;
        const index: number = graphicalLyricWord.GraphicalLyricsEntries.indexOf(lyricEntry);
        let nextLyricEntry: GraphicalLyricEntry = undefined;
        if (index >= 0) {
            nextLyricEntry = graphicalLyricWord.GraphicalLyricsEntries[index + 1];
        }
        if (!nextLyricEntry) {
            return;
        }
        const startStaffLine: StaffLine = <StaffLine>lyricEntry.StaffEntryParent.parentMeasure.ParentStaffLine;
        const nextStaffLine: StaffLine = <StaffLine>nextLyricEntry.StaffEntryParent.parentMeasure.ParentStaffLine;
        const startStaffEntry: GraphicalStaffEntry = lyricEntry.StaffEntryParent;
        const endStaffentry: GraphicalStaffEntry = nextLyricEntry.StaffEntryParent;

        // if on the same StaffLine
        if (lyricEntry.StaffEntryParent.parentMeasure.ParentStaffLine === nextLyricEntry.StaffEntryParent.parentMeasure.ParentStaffLine) {
            // start- and End margins from the text Labels
            const startX: number = startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                startStaffEntry.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.BorderMarginRight -
                lyricEntry.GraphicalLabel.CenteringXShift; // TODO not sure why this is necessary, see Christbaum measure 9+11, Land der Berge 11-12

            const endX: number = endStaffentry.parentMeasure.PositionAndShape.RelativePosition.x +
                endStaffentry.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.RelativePosition.x +
                nextLyricEntry.GraphicalLabel.PositionAndShape.BorderMarginLeft;
            const y: number = lyricEntry.VerseLineY;
            let numberOfDashes: number = 1;
            const minimumDistanceBetweenDashes: number = this.rules.MinimumDistanceBetweenDashes * startStaffLine.Scale;
            if ((endX - startX) > minimumDistanceBetweenDashes * 3) {
                // *3: need distance between word to first dash, dash to dash, dash to next word
                numberOfDashes = Math.floor((endX - startX) / minimumDistanceBetweenDashes) - 1;
            }
            // check distance and create the adequate number of Dashes
            if (numberOfDashes === 1) {
                // distance between the two GraphicalLyricEntries is big for only one Dash, position in the middle
                this.calculateSingleDashForLyricWord(startStaffLine, startX, endX, y);
            } else {
                // distance is big enough for more Dashes
                // calculate the adequate number of Dashes from the distance between the two LyricEntries
                // distance between the Dashes should be equal
                this.calculateDashes(startStaffLine, startX, endX, y);
            }
        } else {
            // start and end on different StaffLines
            // start margin from the text Label until the End of StaffLine
            const startX: number = startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                startStaffEntry.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.BorderMarginRight;
            const lastGraphicalMeasure: GraphicalMeasure = startStaffLine.Measures[startStaffLine.Measures.length - 1];
            const endX: number = lastGraphicalMeasure.PositionAndShape.RelativePosition.x + lastGraphicalMeasure.PositionAndShape.Size.width;
            let y: number = lyricEntry.VerseLineY;

            // calculate Dashes for the first StaffLine
            this.calculateDashes(startStaffLine, startX, endX, y);

            // calculate Dashes for the second StaffLine (only if endStaffEntry isn't the first StaffEntry of the StaffLine)
            if (nextStaffLine && // check for undefined objects e.g. when drawingRange given
                nextStaffLine.Measures[0] &&
                endStaffentry.parentMeasure.ParentStaffLine &&
                !(endStaffentry === endStaffentry.parentMeasure.staffEntries[0] &&
                endStaffentry.parentMeasure === endStaffentry.parentMeasure.ParentStaffLine.Measures[0])) {
                const secondStartX: number = nextStaffLine.Measures[0].staffEntries[0].PositionAndShape.RelativePosition.x;
                const secondEndX: number = endStaffentry.parentMeasure.PositionAndShape.RelativePosition.x +
                    endStaffentry.PositionAndShape.RelativePosition.x +
                    nextLyricEntry.GraphicalLabel.PositionAndShape.BorderMarginLeft;
                y = nextLyricEntry.VerseLineY;
                this.calculateDashes(nextStaffLine, secondStartX, secondEndX, y);
            }
        }
    }

    /**
     * This method calculates Dashes for a LyricWord.
     * @param staffLine
     * @param startX
     * @param endX
     * @param y
     */
    private calculateDashes(staffLine: StaffLine, startX: number, endX: number, y: number): void {
        let distance: number = endX - startX;
        const minimumDistanceBetweenDashes: number = this.rules.MinimumDistanceBetweenDashes * staffLine.Scale;
        if (distance < minimumDistanceBetweenDashes * 3) {
            this.calculateSingleDashForLyricWord(staffLine, startX, endX, y);
        } else {
            // enough distance for more Dashes
            const numberOfDashes: number = Math.floor(distance / minimumDistanceBetweenDashes) - 1;
            const distanceBetweenDashes: number = distance / (numberOfDashes + 1);
            let counter: number = 0;

            startX += distanceBetweenDashes;
            endX -= distanceBetweenDashes;
            while (counter <= Math.floor(numberOfDashes / 2.0) && endX > startX) {
                distance = this.calculateRightAndLeftDashesForLyricWord(staffLine, startX, endX, y);
                startX += distanceBetweenDashes;
                endX -= distanceBetweenDashes;
                counter++;
            }

            // if the remaining distance isn't big enough for two Dashes,
            // but long enough for a middle dash inbetween,
            // then put the last Dash in the middle of the remaining distance
            if (distance > distanceBetweenDashes * 2) {
                this.calculateSingleDashForLyricWord(staffLine, startX, endX, y);
            }
        }
    }

    /**
     * This method calculates a single Dash for a LyricWord, positioned in the middle of the given distance.
     * @param {StaffLine} staffLine
     * @param {number} startX
     * @param {number} endX
     * @param {number} y
     */
    private calculateSingleDashForLyricWord(staffLine: StaffLine, startX: number, endX: number, y: number): void {
        const label: Label = new Label("-");
        label.colorDefault = this.rules.DefaultColorLyrics; // if undefined, no change. saves an if check
        let textHeight: number = this.rules.LyricsHeight * staffLine.Scale;
        if (endX - startX < 0.8 * staffLine.Scale) {
            textHeight *= 0.8;
            y -= 0.1 * textHeight; // dash moves downwards when textHeight is reduced. counteract that.
            //xShift = -0.1;
            // x-position is situational, sometimes it's slightly right-leaning and tends to overlap with the right LyricsEntry
            //   (see Cornelius - Christbaum, measure 9 and 11 ("li-che", "li-ger"), due to centering x-shift = GraphicalLabel.CenteringXShift)
            // sometimes the x-position is perfect and the interval is extremely narrow
            //   (see Mozart/Holzer Land der Berge measure 11-12)
            // or even slightly too far left (Beethoven Geliebte measure 4, due to centering x-shift = GraphicalLabel.CenteringXShift)
        }
        const dash: GraphicalLabel = new GraphicalLabel(
            label, textHeight, TextAlignmentEnum.CenterBottom, this.rules);
        dash.SVGClass = "osmd-dash";
        dash.setLabelPositionAndShapeBorders();
        staffLine.LyricsDashes.push(dash);
        if (this.staffLinesWithLyricWords.indexOf(staffLine) === -1) {
            this.staffLinesWithLyricWords.push(staffLine);
        }
        dash.PositionAndShape.Parent = staffLine.PositionAndShape;
        const relative: PointF2D = new PointF2D(startX + (endX - startX) / 2, y);
        dash.PositionAndShape.RelativePosition = relative;
    }

    /**
     * Layouts the underscore line when a lyric entry is marked as extend
     * @param {GraphicalLyricEntry} lyricEntry
     */
    private calculateLyricExtend(lyricEntry: GraphicalLyricEntry): void {
        let startY: number = lyricEntry.VerseLineY;
        const startStaffEntry: GraphicalStaffEntry = lyricEntry.StaffEntryParent;
        const startStaffLine: StaffLine = startStaffEntry.parentMeasure.ParentStaffLine;

        // find endstaffEntry and staffLine
        let endStaffEntry: GraphicalStaffEntry = undefined;
        let endStaffLine: StaffLine = undefined;
        const staffIndex: number = startStaffEntry.parentMeasure.ParentStaff.idInMusicSheet;
        if (!startStaffEntry.parentVerticalContainer) {
            // shouldn't happen since calculateVerticalContainersList covers all measure.staffEntries,
            // but skip rather than crash if some upstream parsing left a staff entry without a container
            return;
        }
        // The extend ends before the next syllable of its own verse (or a rest).
        //   Syllables of other verses don't end it, e.g. when verse 2 has a syllable on each note of a verse 1 melisma.
        const verseNumber: string = lyricEntry.LyricsEntry.VerseNumber;
        const voice: Voice = lyricEntry.LyricsEntry.Parent?.ParentVoice;
        const containers: VerticalGraphicalStaffEntryContainer[] = this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers;
        // where the extend would end at the next syllable of any verse, in case its own verse isn't sung again
        let anyVerseEndStaffEntry: GraphicalStaffEntry = undefined;
        let anyVerseEndStaffLine: StaffLine = undefined;
        let foundAnyVerseSyllable: boolean = false;
        let foundOwnVerseSyllable: boolean = false;
        let measure: GraphicalMeasure = startStaffEntry.parentMeasure;
        let index: number = startStaffEntry.parentVerticalContainer.Index + 1;
        for (; index < containers.length; ++index) {
            const gse: GraphicalStaffEntry = containers[index].StaffEntries[staffIndex];
            if (!gse) {
                continue;
            }
            // hasOnlyRests() is only true if all voices rest, so also check the voice of the syllable,
            //   which could otherwise now be extended over its rests while another voice sings another verse.
            if (gse.hasOnlyRests() || this.voiceRestsInStaffEntry(gse, voice)) {
                break;
            }
            // The verse skips a measure in which its voice sings only other verses, e.g. a first ending sung only in verse 1.
            if (gse.parentMeasure !== measure) {
                measure = gse.parentMeasure;
                if (this.isSungOnlyInOtherVerses(measure, verseNumber, voice)) {
                    break;
                }
            }
            if (this.hasLyricsOfVerse(gse, verseNumber)) {
                foundOwnVerseSyllable = true;
                break;
            }
            if (!foundAnyVerseSyllable && gse.LyricsEntries.length > 0) {
                foundAnyVerseSyllable = true;
                anyVerseEndStaffEntry = endStaffEntry;
                anyVerseEndStaffLine = endStaffLine;
            }
            endStaffEntry = gse;
            endStaffLine = endStaffEntry.parentMeasure.ParentStaffLine;
            if (!endStaffLine) {
                endStaffLine = startStaffEntry.parentMeasure.ParentStaffLine;
            }
        }
        // If the verse isn't sung again (e.g. it ends before the other verses do),
        //   end the extend at the next syllable of any verse, like before, instead of drawing it to the end of the piece.
        if (!foundOwnVerseSyllable && foundAnyVerseSyllable && !this.isVerseSungFrom(index, staffIndex, verseNumber)) {
            endStaffEntry = anyVerseEndStaffEntry;
            endStaffLine = anyVerseEndStaffLine;
        }
        if (!endStaffEntry || !endStaffLine) {
            return;
        }
        // if on the same StaffLine
        if (startStaffLine === endStaffLine && endStaffEntry.parentMeasure.ParentStaffLine) {
            // start- and End margins from the text Labels
            const startX: number = startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                startStaffEntry.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.BorderMarginRight;
            // + startStaffLine.PositionAndShape.AbsolutePosition.x; // doesn't work, done in drawer
            const endX: number = endStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                endStaffEntry.PositionAndShape.RelativePosition.x +
                endStaffEntry.PositionAndShape.BorderMarginRight;
            // + endStaffLine.PositionAndShape.AbsolutePosition.x; // doesn't work, done in drawer
            // TODO maybe add half-width of following note.
            // though we don't have the vexflow note's bbox yet and extend layouting is unconstrained,
            // we have more room for spacing without it.
            // needed in order to line up with the Label's text bottom line (is the y position of the underscore)
            startY -= lyricEntry.GraphicalLabel.Label.fontHeight / 4; // the height of a line
            // create a Line (as underscore after the LyricLabel's End)
            this.calculateSingleLyricWordWithUnderscore(startStaffLine, startX, endX, startY);
        } else { // start and end on different StaffLines
            // start margin from the text Label until the End of StaffLine
            const lastMeasureBb: BoundingBox = startStaffLine.Measures[startStaffLine.Measures.length - 1].PositionAndShape;
            const startX: number = startStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                startStaffEntry.PositionAndShape.RelativePosition.x +
                lyricEntry.GraphicalLabel.PositionAndShape.BorderMarginRight;
            const endX: number = lastMeasureBb.RelativePosition.x +
                lastMeasureBb.Size.width;
            // needed in order to line up with the Label's text bottom line
            startY -= lyricEntry.GraphicalLabel.Label.fontHeight / 4; // the height of a line
            // first Underscore until the StaffLine's End
            this.calculateSingleLyricWordWithUnderscore(startStaffLine, startX, endX, startY);
            if (!endStaffEntry) {
                return;
            }
            // second Underscore in the endStaffLine until endStaffEntry (if endStaffEntry isn't the first StaffEntry of the StaffLine))
            if (endStaffEntry.parentMeasure.ParentStaffLine && endStaffEntry.parentMeasure.staffEntries &&
                // the end staffline's first measure can be missing when it isn't laid out (e.g. a lazy/incremental render batch)
                endStaffLine.Measures[0]?.staffEntries[0] &&
                !(endStaffEntry === endStaffEntry.parentMeasure.staffEntries[0] &&
                endStaffEntry.parentMeasure === endStaffEntry.parentMeasure.ParentStaffLine.Measures[0])) {
                const secondStartX: number = endStaffLine.Measures[0].staffEntries[0].PositionAndShape.RelativePosition.x;
                const secondEndX: number = endStaffEntry.parentMeasure.PositionAndShape.RelativePosition.x +
                    endStaffEntry.PositionAndShape.RelativePosition.x +
                    endStaffEntry.PositionAndShape.BorderMarginRight;
                // On a staffline of another size, the underscore takes the verse's line there, or the start's line scaled.
                let secondY: number = startY;
                if (endStaffLine.Scale !== startStaffLine.Scale) {
                    const verseEntry: GraphicalLyricEntry = endStaffLine.Measures
                        .flatMap((staffMeasure: GraphicalMeasure): GraphicalStaffEntry[] => staffMeasure.staffEntries)
                        .flatMap((staffEntry: GraphicalStaffEntry): GraphicalLyricEntry[] => staffEntry.LyricsEntries)
                        .find((entry: GraphicalLyricEntry): boolean => entry.LyricsEntry.VerseNumber === verseNumber);
                    secondY = verseEntry ? verseEntry.VerseLineY - verseEntry.GraphicalLabel.Label.fontHeight / 4 :
                        startY * endStaffLine.Scale / startStaffLine.Scale;
                }
                this.calculateSingleLyricWordWithUnderscore(endStaffLine, secondStartX, secondEndX, secondY);
            }
        }
    }

    private hasLyricsOfVerse(staffEntry: GraphicalStaffEntry, verseNumber: string): boolean {
        return staffEntry.LyricsEntries.some(entry => entry.LyricsEntry.VerseNumber === verseNumber);
    }

    /** Whether the voice has syllables of other verses in the measure, but none of the given verse. */
    private isSungOnlyInOtherVerses(measure: GraphicalMeasure, verseNumber: string, voice: Voice): boolean {
        const voiceLyrics: GraphicalLyricEntry[] = measure.staffEntries.flatMap(staffEntry => staffEntry.LyricsEntries)
            .filter(lyricEntry => lyricEntry.LyricsEntry.Parent?.ParentVoice === voice);
        return voiceLyrics.length > 0 && !voiceLyrics.some(lyricEntry => lyricEntry.LyricsEntry.VerseNumber === verseNumber);
    }

    /** Whether the verse has a syllable in or after the given vertical container. */
    private isVerseSungFrom(containerIndex: number, staffIndex: number, verseNumber: string): boolean {
        const containers: VerticalGraphicalStaffEntryContainer[] = this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers;
        for (let index: number = containerIndex; index < containers.length; ++index) {
            const gse: GraphicalStaffEntry = containers[index].StaffEntries[staffIndex];
            if (gse && this.hasLyricsOfVerse(gse, verseNumber)) {
                return true;
            }
        }
        return false;
    }

    /** Whether the voice has only rests in the staff entry. False if the voice has no notes there. */
    private voiceRestsInStaffEntry(staffEntry: GraphicalStaffEntry, voice: Voice): boolean {
        if (!voice) {
            return false;
        }
        const voiceEntries: VoiceEntry[] = staffEntry.sourceStaffEntry.VoiceEntries.filter(voiceEntry => voiceEntry.ParentVoice === voice);
        return voiceEntries.length > 0 && voiceEntries.every(voiceEntry => voiceEntry.Notes.every(note => note.isRest()));
    }

    /**
     * This method calculates a single underscoreLine.
     * @param staffLine
     * @param startX
     * @param end
     * @param y
     */
    private calculateSingleLyricWordWithUnderscore(staffLine: StaffLine, startX: number, endX: number, y: number): void {
        const lineStart: PointF2D = new PointF2D(startX, y);
        const lineEnd: PointF2D = new PointF2D(endX, y);
        const graphicalLine: GraphicalLine = new GraphicalLine(lineStart, lineEnd, this.rules.LyricUnderscoreLineWidth);
        graphicalLine.colorHex = this.rules.DefaultColorLyrics; // if undefined, no change. saves an if check
        staffLine.LyricLines.push(graphicalLine);
        if (this.staffLinesWithLyricWords.indexOf(staffLine) === -1) {
            this.staffLinesWithLyricWords.push(staffLine);
        }
    }

    /**
     * This method calculates two Dashes for a LyricWord, positioned at the the two ends of the given distance.
     * @param {StaffLine} staffLine
     * @param {number} startX
     * @param {number} endX
     * @param {number} y
     * @returns {number}
     */
    private calculateRightAndLeftDashesForLyricWord(staffLine: StaffLine, startX: number, endX: number, y: number): number {
        const leftLabel: Label = new Label("-");
        leftLabel.colorDefault = this.rules.DefaultColorLyrics; // if undefined, no change. saves an if check
        const leftDash: GraphicalLabel = new GraphicalLabel(
            leftLabel, this.rules.LyricsHeight * staffLine.Scale, TextAlignmentEnum.CenterBottom, this.rules);
        leftDash.SVGClass = "osmd-dash";
        leftDash.setLabelPositionAndShapeBorders();
        staffLine.LyricsDashes.push(leftDash);
        if (this.staffLinesWithLyricWords.indexOf(staffLine) === -1) {
            this.staffLinesWithLyricWords.push(staffLine);
        }
        leftDash.PositionAndShape.Parent = staffLine.PositionAndShape;
        const leftDashRelative: PointF2D = new PointF2D(startX, y);
        leftDash.PositionAndShape.RelativePosition = leftDashRelative;

        const rightLabel: Label = new Label("-");
        const rightDash: GraphicalLabel = new GraphicalLabel(
            rightLabel, this.rules.LyricsHeight * staffLine.Scale, TextAlignmentEnum.CenterBottom, this.rules);
        rightDash.SVGClass = "osmd-dash";
        rightDash.setLabelPositionAndShapeBorders();
        staffLine.LyricsDashes.push(rightDash);
        rightDash.PositionAndShape.Parent = staffLine.PositionAndShape;
        const rightDashRelative: PointF2D = new PointF2D(endX, y);
        rightDash.PositionAndShape.RelativePosition = rightDashRelative;
        return (rightDash.PositionAndShape.RelativePosition.x - leftDash.PositionAndShape.RelativePosition.x);
    }

    //So we can track shared notes bounding boxes to avoid collision + skyline issues
    protected dynamicExpressionMap: Map<number, BoundingBox> = new Map<number, BoundingBox>();

    private calculateDynamicExpressions(): void {
        const maxIndex: number = Math.min(this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length - 1, this.rules.MaxMeasureToDrawIndex);
        const minIndex: number = Math.min(this.rules.MinMeasureToDrawIndex, this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length);
        if (minIndex <= maxIndex) {
            this.calculateWedgesStartingBeforeDrawingRange(minIndex);
        }
        for (let i: number = minIndex; i <= maxIndex; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            //Reset, beginning of new measure
            this.dynamicExpressionMap.clear();
            for (let j: number = 0; j < sourceMeasure.StaffLinkedExpressions.length; j++) {
                // a measure after the last system drawn (drawUpToSystemNumber) isn't in a staffline
                if (!this.graphicalMusicSheet.MeasureList[i]?.[j]?.ParentStaffLine) {
                    continue;
                }

                if (this.graphicalMusicSheet.MeasureList[i][j].ParentStaff.isVisible()) {
                    for (let k: number = 0; k < sourceMeasure.StaffLinkedExpressions[j].length; k++) {
                        // also a verbal crescendo or diminuendo next to words: the words label doesn't include it
                        //   (see calculateMoodAndUnknownExpression())
                        if (sourceMeasure.StaffLinkedExpressions[j][k].InstantaneousDynamic !== undefined ||
                            (sourceMeasure.StaffLinkedExpressions[j][k].StartingContinuousDynamic !== undefined &&
                                sourceMeasure.StaffLinkedExpressions[j][k].StartingContinuousDynamic.StartMultiExpression ===
                                sourceMeasure.StaffLinkedExpressions[j][k])
                        ) {
                            this.calculateDynamicExpressionsForMultiExpression(sourceMeasure.StaffLinkedExpressions[j][k], i, j);
                        }
                    }
                }
            }
        }
        this.dynamicExpressionMap.clear();
    }

    /**
     * Calculates the wedges that start before the drawing range (EngravingRules.MinMeasureToDrawIndex, e.g. drawFromMeasureNumber)
     * and end in it or after it: they are drawn from the start of its first measure, like after a system break (see
     * calculateGraphicalContinuousDynamic()). A verbal one like "cresc." is drawn at its start only, so not at all then.
     * @param firstMeasureIndex the index of the first measure drawn
     */
    private calculateWedgesStartingBeforeDrawingRange(firstMeasureIndex: number): void {
        const firstMeasures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[firstMeasureIndex];
        if (!firstMeasures) {
            return;
        }
        for (let i: number = 0; i < firstMeasureIndex; i++) {
            const staffLinkedExpressions: MultiExpression[][] = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i].StaffLinkedExpressions;
            for (let staffIndex: number = 0; staffIndex < staffLinkedExpressions.length; staffIndex++) {
                if (!firstMeasures[staffIndex]?.ParentStaff.isVisible()) {
                    continue;
                }
                for (const multiExpression of staffLinkedExpressions[staffIndex]) {
                    const wedge: ContinuousDynamicExpression = multiExpression.StartingContinuousDynamic;
                    if (wedge?.StartMultiExpression === multiExpression && !(wedge.Label?.length > 0) &&
                        wedge.EndMultiExpression?.SourceMeasureParent.measureListIndex >= firstMeasureIndex) {
                        this.calculateWedgeStartingBeforeDrawingRange(wedge, firstMeasureIndex, staffIndex);
                    }
                }
            }
        }
    }

    private calculateOctaveShifts(): void {
        for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            for (let j: number = 0; j < sourceMeasure.StaffLinkedExpressions.length; j++) {
                if (!this.graphicalMusicSheet.MeasureList[i] || !this.graphicalMusicSheet.MeasureList[i][j]) {
                    continue;
                }
                if (this.graphicalMusicSheet.MeasureList[i][j].ParentStaff.isVisible()) {
                    for (let k: number = 0; k < sourceMeasure.StaffLinkedExpressions[j].length; k++) {
                        if ((sourceMeasure.StaffLinkedExpressions[j][k].OctaveShiftStart)) {
                            this.calculateSingleOctaveShift(sourceMeasure, sourceMeasure.StaffLinkedExpressions[j][k], i, j);
                        }
                    }
                }
            }
        }
    }

    private calculatePedals(): void {
        for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            for (let j: number = 0; j < sourceMeasure.StaffLinkedExpressions.length; j++) {
                if (!this.graphicalMusicSheet.MeasureList[i] || !this.graphicalMusicSheet.MeasureList[i][j]) {
                    continue;
                }
                if (this.graphicalMusicSheet.MeasureList[i][j].ParentStaff.isVisible()) {
                    for (let k: number = 0; k < sourceMeasure.StaffLinkedExpressions[j].length; k++) {
                        if ((sourceMeasure.StaffLinkedExpressions[j][k].PedalStart)) {
                            this.calculateSinglePedal(sourceMeasure, sourceMeasure.StaffLinkedExpressions[j][k], i, j);
                        }
                    }
                }
            }
        }
        this.updateBottomLinesWithPedals();
    }

    private calculateWavyLines(): void {
        for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            for (let j: number = 0; j < sourceMeasure.StaffLinkedExpressions.length; j++) {
                if (!this.graphicalMusicSheet.MeasureList[i] || !this.graphicalMusicSheet.MeasureList[i][j]) {
                    continue;
                }
                if (this.graphicalMusicSheet.MeasureList[i][j].ParentStaff.isVisible()) {
                    for (let k: number = 0; k < sourceMeasure.StaffLinkedExpressions[j].length; k++) {
                        if ((sourceMeasure.StaffLinkedExpressions[j][k].WavyLineStart)) {
                            this.calculateSingleWavyLine(sourceMeasure, sourceMeasure.StaffLinkedExpressions[j][k], i, j);
                        }
                    }
                }
            }
        }
    }

    private getFirstLeftNotNullStaffEntryFromContainer(horizontalIndex: number, verticalIndex: number, multiStaffInstrument: boolean): GraphicalStaffEntry {
        if (this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[horizontalIndex].StaffEntries[verticalIndex]) {
            return this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[horizontalIndex].StaffEntries[verticalIndex];
        }
        for (let i: number = horizontalIndex - 1; i >= 0; i--) {
            if (this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[i].StaffEntries[verticalIndex]) {
                return this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[i].StaffEntries[verticalIndex];
            }
        }
        return undefined;
    }

    private getFirstRightNotNullStaffEntryFromContainer(horizontalIndex: number, verticalIndex: number, multiStaffInstrument: boolean): GraphicalStaffEntry {
        if (this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[horizontalIndex].StaffEntries[verticalIndex]) {
            return this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[horizontalIndex].StaffEntries[verticalIndex];
        }
        for (let i: number = horizontalIndex + 1; i < this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers.length; i++) {
            if (this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[i].StaffEntries[verticalIndex]) {
                return this.graphicalMusicSheet.VerticalGraphicalStaffEntryContainers[i].StaffEntries[verticalIndex];
            }
        }
        return undefined;
    }

    private calculateWordRepetitionInstructions(): void {
        // Track currently active volta spans (can have multiple nested or sequential)
        // Each span tracks: startMeasure index, endingIndices
        const activeVoltaSpans: {startMeasure: number, endingIndices: number[]}[] = [];

        for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];

            // Check if this measure has a Begin or End ending instruction
            let hasBeginEnding: boolean = false;
            let hasEndEnding: boolean = false;
            let beginEndingIndices: number[] = undefined;

            for (const instruction of sourceMeasure.FirstRepetitionInstructions) {
                if (instruction.type === RepetitionInstructionEnum.Ending && instruction.alignment === AlignmentType.Begin) {
                    hasBeginEnding = true;
                    beginEndingIndices = instruction.endingIndices;
                }
            }

            for (const instruction of sourceMeasure.LastRepetitionInstructions) {
                if (instruction.type === RepetitionInstructionEnum.Ending &&
                    (instruction.alignment === AlignmentType.End || instruction.alignment === AlignmentType.Discontinue)) {
                    hasEndEnding = true;
                }
            }

            // If this is a Begin ending, start tracking a new volta span
            if (hasBeginEnding) {
                activeVoltaSpans.push({startMeasure: i, endingIndices: beginEndingIndices});
            }

            // Process all regular instructions.
            //   One sign or text of each kind per measure (not for endings): e.g. the Fine that a D.C. al Fine found backwards
            //   is a second instruction if the Fine also belongs to a segno's repetition.
            const drawnTypes: RepetitionInstructionEnum[] = [];
            for (const instruction of sourceMeasure.FirstRepetitionInstructions.concat(sourceMeasure.LastRepetitionInstructions)) {
                if (instruction.type !== RepetitionInstructionEnum.Ending) {
                    if (drawnTypes.indexOf(instruction.type) >= 0) {
                        continue;
                    }
                    drawnTypes.push(instruction.type);
                }
                this.calculateWordRepetitionInstruction(instruction, i);
            }

            // Add continuing volta line:
            //   If this measure has no Begin or End volta/instruction but we have active volta spans,
            //   and this measure is AFTER the start of the span (not the same measure),
            //   then add a MID volta. (continuing volta line in a measure between start and end volta measure)
            if (!hasBeginEnding && !hasEndEnding && activeVoltaSpans.length > 0) {
                // Use the most recent active span
                const activeSpan: {startMeasure: number, endingIndices: number[]} = activeVoltaSpans[activeVoltaSpans.length - 1];
                if (i > activeSpan.startMeasure) {
                    const midInstruction: RepetitionInstruction = new RepetitionInstruction(
                        i, RepetitionInstructionEnum.Ending, AlignmentType.Mid, undefined, activeSpan.endingIndices
                    );
                    this.calculateWordRepetitionInstruction(midInstruction, i);
                }
            }

            // If this is an End ending, close the active volta span
            if (hasEndEnding && activeVoltaSpans.length > 0) {
                activeVoltaSpans.pop();
            }
        }
        this.layoutVoltas();
    }

    private calculateRepetitionEndings(): void {
        const musicsheet: MusicSheet = this.graphicalMusicSheet.ParentMusicSheet;
        for (let idx: number = 0, len: number = musicsheet.Repetitions.length; idx < len; ++idx) {
            const repetition: Repetition = musicsheet.Repetitions[idx];
            this.calcGraphicalRepetitionEndingsRecursively(repetition);
        }
    }

    private calculateTempoExpressions(): void {
        const maxIndex: number = Math.min(this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length - 1, this.rules.MaxMeasureToDrawIndex);
        const minIndex: number = this.rules.MinMeasureToDrawIndex;
        // Tempo text (the first entry of a tempo expression, e.g. "Adagio") goes above the staff. Set before the metronome
        //   marks are measured: a mark rises over tempo text above the staff at its time (createMetronomeMark()). Set after
        //   them, the first calculation saw the placement read from the XML, e.g. below without a placement attribute, and
        //   a later one (the next render(), e.g. on a resize, or after updateGraphic()) this one, and drew such a mark higher.
        for (const sourceMeasure of this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures) {
            for (const expression of sourceMeasure.TempoExpressions) {
                const firstEntry: AbstractTempoExpression = expression.EntriesList[0]?.Expression;
                if (firstEntry instanceof InstantaneousTempoExpression) {
                    firstEntry.Placement = PlacementEnum.Above;
                }
            }
        }
        // Measure marks against notation, lay out text, then resolve their actual mutual collisions.
        if (this.rules.MetronomeMarksDrawn) {
            // A direction may be stored outside the drawing range while its display anchor is inside it.
            for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
                for (const expression of this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i].TempoExpressions) {
                    for (const entry of expression.EntriesList) {
                        if (entry.Expression instanceof InstantaneousTempoExpression && entry.Expression.isMetronomeMark &&
                            entry.Expression.printObject) {
                            this.createMetronomeMark(entry.Expression);
                        }
                    }
                }
            }
        }
        for (let i: number = minIndex; i <= maxIndex; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            for (const expression of sourceMeasure.TempoExpressions) {
                this.calculateTempoExpressionsForMultiTempoExpression(sourceMeasure, expression, i);
            }
        }
        this.layoutMetronomeMarks();
    }

    private calculateRehearsalMarks(): void {
        if (!this.rules.RenderRehearsalMarks) {
            return;
        }
        for (const measure of this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures) {
            this.calculateRehearsalMark(measure);
        }
    }

    protected calculateRehearsalMark(measure: SourceMeasure): void {
        throw new Error(this.abstractNotImplementedErrorMessage);
    }

    private calculateMoodAndUnknownExpressions(): void {
        for (let i: number = 0; i < this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures.length; i++) {
            const sourceMeasure: SourceMeasure = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures[i];
            for (let j: number = 0; j < sourceMeasure.StaffLinkedExpressions.length; j++) {
                if (!this.graphicalMusicSheet.MeasureList[i] || !this.graphicalMusicSheet.MeasureList[i][j]) {
                    continue;
                }
                let staffIndexToUse: number = j;
                if (!this.graphicalMusicSheet.MeasureList[i][j].ParentStaff.isVisible()) {
                    // If this staff is hidden and it's the first staff (j === 0) (see #1621),
                    // find the first visible staff to render expressions on (similar to rehearsal mark fix #1555)
                    if (j === 0) {
                        let foundVisibleStaff: boolean = false;
                        for (let s: number = 0; s < this.graphicalMusicSheet.MeasureList[i].length; s++) {
                            if (this.graphicalMusicSheet.MeasureList[i][s]?.ParentStaff.isVisible()) {
                                staffIndexToUse = s; // render words on this staff instead of first/invisible staff (see #1621)
                                foundVisibleStaff = true;
                                break;
                            }
                        }
                        if (!foundVisibleStaff) {
                            continue; // No visible staff found, skip this expression
                        }
                    } else {
                        continue; // Non-first staff is hidden, skip its expressions
                    }
                }
                for (let k: number = 0; k < sourceMeasure.StaffLinkedExpressions[j].length; k++) {
                    if ((sourceMeasure.StaffLinkedExpressions[j][k].MoodList.length > 0) ||
                        (sourceMeasure.StaffLinkedExpressions[j][k].UnknownList.length > 0)) {
                        this.calculateMoodAndUnknownExpression(sourceMeasure.StaffLinkedExpressions[j][k], i, staffIndexToUse);
                    }
                }
            }
        }
    }

    /**
     * Calculates the desired stem direction depending on the number (or type) of voices.
     * If more than one voice is there, the main voice (typically the first or upper voice) will get stem up direction.
     * The others get stem down direction.
     * @param voiceEntry the voiceEntry for which the stem direction has to be calculated
     */
    private calculateStemDirectionFromVoices(voiceEntry: VoiceEntry): void {
        // Stem direction calculation:
        const hasLink: boolean = voiceEntry.ParentSourceStaffEntry.Link !== undefined;
        if (hasLink) {
            // in case of StaffEntryLink don't check mainVoice / linkedVoice
            if (voiceEntry === voiceEntry.ParentSourceStaffEntry.VoiceEntries[0]) {
                // set stem up:
                voiceEntry.WantedStemDirection = StemDirectionType.Up;
                return;
            } else {
                // set stem down:
                voiceEntry.WantedStemDirection = StemDirectionType.Down;
                return;
            }
        } else {
            if (this.isSecondaryVoice(voiceEntry)) {
                // Linked (secondary) voice: stem down. With AutoStemSecondaryVoicesWhenAloneInMeasure, a secondary
                //   voice that is the only voice with entries in this measure on this staff has no voice to avoid and
                //   keeps WantedStemDirection undefined, i.e. gets pitch-based stems (#1719). Checking only the same
                //   staff entry would not do: under a sustained main-voice note the secondary voice's notes would
                //   flip to pitch-based stems mid-measure (e.g. The Entertainer m.56).
                if (!this.rules.AutoStemSecondaryVoicesWhenAloneInMeasure || this.otherVoicePresentInMeasure(voiceEntry)) {
                    voiceEntry.WantedStemDirection = StemDirectionType.Down;
                }
            } else {
                // if this voiceEntry belongs to the mainVoice:
                // check first that there are also more voices present (not counting those left out of the layout):
                const voiceEntries: VoiceEntry[] = voiceEntry.ParentSourceStaffEntry.VoiceEntries;
                if (voiceEntries.length > 1 && voiceEntries.some((entry: VoiceEntry): boolean =>
                    entry !== voiceEntry && !this.isLeftOutOfLayout(entry.ParentVoice))) {
                    // as this voiceEntry belongs to the mainVoice: stem Up
                    voiceEntry.WantedStemDirection = StemDirectionType.Up;
                }
            }
        }
        // setBeamNotesWantedStemDirections() will be called at end of measure (createGraphicalMeasure)
    }

    /** Whether a voice other than the given entry's has an entry (note or rest) in the same measure on the same staff,
     *  with onlyVisible one with a note or rest that is drawn (Note.isVisible()), e.g. not of a voice only for playback
     *  (print-object="no"). A voice left out of the layout (hidden, see isLeftOutOfLayout()) doesn't count.
     *  A voice with most of its entries of the measure on another staff doesn't count: it only crosses into this staff,
     *  e.g. the top notes of a left-hand arpeggio in the right hand's staff (Dichterliebe m.9). */
    private otherVoicePresentInMeasure(voiceEntry: VoiceEntry, onlyVisible: boolean = false): boolean {
        return this.otherVoiceHasEntryInMeasure(voiceEntry, (otherVoiceEntry: VoiceEntry): boolean =>
            !this.isLeftOutOfLayout(otherVoiceEntry.ParentVoice) &&
            (!onlyVisible || otherVoiceEntry.Notes.some((note: Note) => note.isVisible())));
    }

    /** Whether a voice left out of the layout (hidden, see isLeftOutOfLayout()) has an entry in the same measure on the same staff
     *  as the given entry, so that the given entry's voice is laid out without it there, e.g. as the only voice of the staff.
     *  Like in otherVoicePresentInMeasure(), a voice with most of its entries of the measure on another staff doesn't count. */
    private leftOutVoicePresentInMeasure(voiceEntry: VoiceEntry): boolean {
        if (!voiceEntry.ParentSourceStaffEntry.ParentStaff.Voices.some((voice: Voice): boolean => this.isLeftOutOfLayout(voice))) {
            return false; // nothing left out on the staff: the common case, without looking through the measure
        }
        return this.otherVoiceHasEntryInMeasure(voiceEntry, (otherVoiceEntry: VoiceEntry): boolean =>
            this.isLeftOutOfLayout(otherVoiceEntry.ParentVoice));
    }

    /** Whether a voice other than the given entry's has an entry that fulfills the condition in the same measure on the same staff,
     *  except a voice with most of its entries of the measure on another staff (see otherVoicePresentInMeasure()). */
    private otherVoiceHasEntryInMeasure(voiceEntry: VoiceEntry, condition: (otherVoiceEntry: VoiceEntry) => boolean): boolean {
        const staffEntry: SourceStaffEntry = voiceEntry.ParentSourceStaffEntry;
        const staffIndex: number = staffEntry.ParentStaff.idInMusicSheet;
        const measure: SourceMeasure = staffEntry.VerticalContainerParent.ParentMeasure;
        for (const container of measure.VerticalSourceStaffEntryContainers) {
            const otherStaffEntry: SourceStaffEntry = container.StaffEntries[staffIndex];
            if (!otherStaffEntry) {
                continue;
            }
            for (const otherVoiceEntry of otherStaffEntry.VoiceEntries) {
                if (otherVoiceEntry.ParentVoice !== voiceEntry.ParentVoice && condition(otherVoiceEntry) &&
                    !this.voiceMostlyOnOtherStaves(otherVoiceEntry.ParentVoice, measure, staffIndex)) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Whether the notes of the voice are left out of the layout, as if they weren't there: a voice hidden in its shown instrument
     *  (Voice.isHiddenInShownInstrument()), unless EngravingRules.HiddenVoicesKeepLayout lays it out like hidden notes. */
    private isLeftOutOfLayout(voice: Voice): boolean {
        return !this.rules.HiddenVoicesKeepLayout && voice.isHiddenInShownInstrument();
    }

    /** Whether the entry's voice gets the stems of a secondary voice (down where other voices are), not those of the main voice
     *  (up): a linked voice (LinkedVoice, not the first voice of its staff, e.g. a hymn's alto under the soprano), unless all the
     *  voices before it on the staff are left out of the layout (see isLeftOutOfLayout()): then it's the first voice drawn there,
     *  e.g. the alto with the soprano hidden. */
    private isSecondaryVoice(voiceEntry: VoiceEntry): boolean {
        const voice: Voice = voiceEntry.ParentVoice;
        if (!(voice instanceof LinkedVoice)) {
            return false;
        }
        const staffVoices: Voice[] = voiceEntry.ParentSourceStaffEntry.ParentStaff.Voices;
        const index: number = staffVoices.indexOf(voice);
        return index <= 0 || staffVoices.slice(0, index).some((staffVoice: Voice): boolean => !this.isLeftOutOfLayout(staffVoice));
    }

    /** The voice entries of the source staff entry to lay out: all except those of voices left out of the layout (hidden, see
     *  isLeftOutOfLayout()). Where only such voices start, none, so that the staff entry is left out too, unless it has more to
     *  draw than notes, like a chord symbol or a clef or key change: then their entries are laid out to carry it, but not drawn
     *  (Note.isVisible() is false for them), like hidden notes (print-object="no"). */
    private voiceEntriesToLayOut(sourceStaffEntry: SourceStaffEntry): VoiceEntry[] {
        const voiceEntries: VoiceEntry[] = sourceStaffEntry.VoiceEntries;
        if (!voiceEntries.some((voiceEntry: VoiceEntry): boolean => this.isLeftOutOfLayout(voiceEntry.ParentVoice))) {
            return voiceEntries;
        }
        const laidOut: VoiceEntry[] = voiceEntries.filter((voiceEntry: VoiceEntry): boolean => !this.isLeftOutOfLayout(voiceEntry.ParentVoice));
        const hasMoreThanNotes: boolean = sourceStaffEntry.Instructions.length > 0 || sourceStaffEntry.Link !== undefined ||
            this.rules.RenderChordSymbols && sourceStaffEntry.ChordContainers?.length > 0;
        return laidOut.length === 0 && hasMoreThanNotes ? voiceEntries : laidOut;
    }

    /** Draws the lyrics of the voices that are left out of the layout at the staff entry (hidden, see voiceEntriesToLayOut()) under
     *  the visible notes that start there, for the verses that these have no lyrics of themselves: e.g. a hymn's lyrics, given with
     *  the soprano, under the alto when only the alto is shown (EngravingRules.RenderLyricsOfHiddenVoices). Where no visible note
     *  starts, the syllable is left out. */
    private handleLyricsOfLeftOutVoices(sourceStaffEntry: SourceStaffEntry, laidOutVoiceEntries: VoiceEntry[],
                                        graphicalStaffEntry: GraphicalStaffEntry, openLyricWords: LyricWord[]): void {
        if (!this.rules.RenderLyricsOfHiddenVoices || laidOutVoiceEntries.length === sourceStaffEntry.VoiceEntries.length) {
            return; // nothing left out here, or the left-out entries are laid out to carry e.g. a chord symbol, but no visible note
        }
        const visibleNoteStartsHere: boolean = laidOutVoiceEntries.some((voiceEntry: VoiceEntry): boolean =>
            !voiceEntry.IsGrace && voiceEntry.Notes.some((note: Note): boolean => !note.isRest() && note.isVisible()));
        if (!visibleNoteStartsHere) {
            return;
        }
        for (const voiceEntry of sourceStaffEntry.VoiceEntries) {
            if (!voiceEntry.IsGrace && voiceEntry.LyricsEntries.size() > 0 && !laidOutVoiceEntries.includes(voiceEntry)) {
                this.handleVoiceEntryLyrics(voiceEntry, graphicalStaffEntry, openLyricWords, true);
            }
        }
    }

    /** Whether the voice has more entries in the measure on other staves than on the staff with the given index. */
    private voiceMostlyOnOtherStaves(voice: Voice, measure: SourceMeasure, staffIndex: number): boolean {
        let entriesOnStaff: number = 0;
        let entriesElsewhere: number = 0;
        for (const container of measure.VerticalSourceStaffEntryContainers) {
            container.StaffEntries.forEach((staffEntry: SourceStaffEntry, index: number) => {
                if (staffEntry?.VoiceEntries.some((entry: VoiceEntry) => entry.ParentVoice === voice)) {
                    if (index === staffIndex) {
                        entriesOnStaff++;
                    } else {
                        entriesElsewhere++;
                    }
                }
            });
        }
        return entriesElsewhere > entriesOnStaff;
    }

    /** Sets a voiceEntry's stem direction to one already set in other notes in its beam, if it has one. */
    private setBeamNotesWantedStemDirections(voiceEntry: VoiceEntry): void {
        if (!(voiceEntry.Notes.length > 0)) {
            return;
        }
        // don't just set direction if undefined. if there's a note in the beam with a different stem direction, Vexflow draws it with an unending stem.
        // if (voiceEntry.WantedStemDirection === StemDirectionType.Undefined) {
        const beam: Beam = voiceEntry.Notes[0].NoteBeam;
        if (beam) {
            // if there is a beam, find any already set stemDirection in the beam:
            // Skip hidden notes (notehead="none") when determining beam direction
            for (const note of beam.Notes) {
                // if (note.ParentVoiceEntry === voiceEntry) {
                //     continue; // this could cause a misreading, also potentially in cross-staf beams, in any case it's unnecessary.
                //} else if

                // Skip notes with NONE notehead - they shouldn't influence beam direction
                if (note.Notehead?.Shape === NoteHeadShape.NONE) {
                    continue;
                }

                if (note.ParentVoiceEntry.WantedStemDirection !== StemDirectionType.Undefined) {
                    if (note.ParentVoiceEntry.ParentSourceStaffEntry.ParentStaff.Id === voiceEntry.ParentSourceStaffEntry.ParentStaff.Id) {
                        // set the stem direction
                        voiceEntry.WantedStemDirection = note.ParentVoiceEntry.WantedStemDirection;
                        break;
                    }
                }
            }
        }
    }
}
