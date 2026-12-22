import { TieTypes } from "../../../Common/Enums";
import { IMeasureWidthCarryState, MusicSheetCalculator } from "../MusicSheetCalculator";
import { VexFlowGraphicalSymbolFactory } from "./VexFlowGraphicalSymbolFactory";
import { GraphicalMeasure } from "../GraphicalMeasure";
import { VexFlowMeasureRepeat } from "./VexFlowMeasureRepeat";
import { MeasureRepeatInstruction, MeasureRepeatType } from "../../VoiceData/Instructions/MeasureRepeatInstruction";
import { StaffLine } from "../StaffLine";
import { SkyBottomLineBatchCalculator } from "../SkyBottomLineBatchCalculator";
import { SkyBottomLineCalculator } from "../SkyBottomLineCalculator";
import { Fonts } from "../../../Common/Enums/Fonts";
import { FontStyles } from "../../../Common/Enums/FontStyles";
import { VoiceEntry } from "../../VoiceData/VoiceEntry";
import { GraphicalNote } from "../GraphicalNote";
import { GraphicalStaffEntry } from "../GraphicalStaffEntry";
import { GraphicalTie } from "../GraphicalTie";
import { Tie } from "../../VoiceData/Tie";
import { SourceMeasure } from "../../VoiceData/SourceMeasure";
import { SourceStaffEntry } from "../../VoiceData/SourceStaffEntry";
import { MultiExpression } from "../../VoiceData/Expressions/MultiExpression";
import { RepetitionInstruction, RepetitionInstructionEnum } from "../../VoiceData/Instructions/RepetitionInstruction";
import { Beam } from "../../VoiceData/Beam";
import { ClefInstruction } from "../../VoiceData/Instructions/ClefInstruction";
import { OctaveEnum, OctaveShift } from "../../VoiceData/Expressions/ContinuousExpressions/OctaveShift";
import { Fraction } from "../../../Common/DataObjects/Fraction";
import { LyricWord } from "../../VoiceData/Lyrics/LyricsWord";
import { OrnamentContainer, OrnamentEnum } from "../../VoiceData/OrnamentContainer";
import { Articulation } from "../../VoiceData/Articulation";
import { Tuplet } from "../../VoiceData/Tuplet";
import { IVerticalMeasureFormat, VexFlowMeasure } from "./VexFlowMeasure";
import { VexFlowTextMeasurer } from "./VexFlowTextMeasurer";
import { VexFlowMusicSystem } from "./VexFlowMusicSystem";
import Vex from "vexflow";
import VF = Vex.Flow;
import { log } from "../../../Common/Logging";
import { unitInPixels } from "./VexFlowMusicSheetDrawer";
import { VexFlowGraphicalNote } from "./VexFlowGraphicalNote";
import { TechnicalInstruction } from "../../VoiceData/Instructions/TechnicalInstruction";
import { GraphicalLyricEntry } from "../GraphicalLyricEntry";
import { LyricsEntry } from "../../VoiceData/Lyrics/LyricsEntry";
import { GraphicalLyricWord } from "../GraphicalLyricWord";
import { VexFlowStaffEntry } from "./VexFlowStaffEntry";
import { VexFlowOctaveShift } from "./VexFlowOctaveShift";
import { VexFlowInstantaneousDynamicExpression } from "./VexFlowInstantaneousDynamicExpression";
import { Slur } from "../../VoiceData/Expressions/ContinuousExpressions/Slur";
/* VexFlow Version - for later use
// import { VexFlowSlur } from "./VexFlowSlur";
// import { VexFlowStaffLine } from "./VexFlowStaffLine";
// import { VexFlowVoiceEntry } from "./VexFlowVoiceEntry";
*/
import { PointF2D } from "../../../Common/DataObjects/PointF2D";
import { TextAlignmentEnum, TextAlignment } from "../../../Common/Enums/TextAlignment";
import { GraphicalSlur } from "../GraphicalSlur";
import { BoundingBox } from "../BoundingBox";
import { ContinuousDynamicExpression } from "../../VoiceData/Expressions/ContinuousExpressions/ContinuousDynamicExpression";
import { VexFlowContinuousDynamicExpression } from "./VexFlowContinuousDynamicExpression";
import { InstantaneousTempoExpression, MetronomeNoteGroup, TempoType } from "../../VoiceData/Expressions/InstantaneousTempoExpression";
import { AlignRestOption } from "../../../OpenSheetMusicDisplay/OSMDOptions";
import { VexFlowStaffLine } from "./VexFlowStaffLine";
import { EngravingRules } from "../EngravingRules";
import { VexflowStafflineNoteCalculator } from "./VexflowStafflineNoteCalculator";
import { MusicSystem } from "../MusicSystem";
import { NoteTypeHandler } from "../../VoiceData/NoteType";
import { VexFlowConverter } from "./VexFlowConverter";
import { TabNote } from "../../VoiceData/TabNote";
import { PlacementEnum } from "../../VoiceData/Expressions";
import { GraphicalChordSymbolContainer } from "../GraphicalChordSymbolContainer";
import { RehearsalExpression } from "../../VoiceData/Expressions/RehearsalExpression";
import { SystemLinesEnum } from "../SystemLinesEnum";
import { Pedal } from "../../VoiceData/Expressions/ContinuousExpressions/Pedal";
import { VexFlowPedal } from "./VexFlowPedal";
import { MusicSymbol } from "../MusicSymbol";
import { VexFlowVoiceEntry } from "./VexFlowVoiceEntry";
import { CollectionUtil } from "../../../Util/CollectionUtil";
import { GraphicalGlissando } from "../GraphicalGlissando";
import { Glissando } from "../../VoiceData/Glissando";
import { VexFlowGlissando } from "./VexFlowGlissando";
import { WavyLine } from "../../VoiceData/Expressions/ContinuousExpressions/WavyLine";
import { VexFlowVibratoBracket } from "./VexFlowVibratoBracket";
import { Staff } from "../../VoiceData/Staff";
import { Note, TremoloBetweenNotes } from "../../VoiceData/Note";
import { GeometricSkyBottomLineContext } from "../GeometricSkyBottomLineContext";
import { GraphicalInstantaneousTempoExpression } from "../GraphicalInstantaneousTempoExpression";
import { VexFlowStaffScale } from "./VexFlowStaffScale";

/** Extents of a drawing, in pixels relative to its staffline and the top line of its staff. */
interface IMetronomeBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface IMetronomePlacement {
  measure: VexFlowMeasure;
  expression: InstantaneousTempoExpression;
  mark: VF.StaveTempo;
  bounds: IMetronomeBounds;
  yShift: number;
}

export class VexFlowMusicSheetCalculator extends MusicSheetCalculator {
  /** space needed for a dash for lyrics spacing, calculated once */
  private dashSpace: number;
  public beamsNeedUpdate: boolean = false;
  /** Per-staff overflow (in pre-elongation units) of the previous measure's last lyric/chord
   *  past its bar line. Used to prevent the next measure's first lyric/chord from colliding
   *  with the overflow. Indexed first by Staff, then by verse/container index. */
  private previousLyricOverflowsByStaff: Map<Staff, number[]> = new Map<Staff, number[]>();
  private previousChordOverflowsByStaff: Map<Staff, number[]> = new Map<Staff, number[]>();
  /** The format of each vertical measure in formatMeasures(), for the next skyline calculation, which formats every measure
   *  again: the repeats of these formats are skipped (see VexFlowMeasure.format()). Used once, by calculateSkyBottomLines(). */
  private formatMeasuresFormats: Map<SourceMeasure, IVerticalMeasureFormat> = undefined;
  /** Multi-measure repeat units awaiting skyline reservation in the current render. */
  private measureRepeatUnitsPendingSkyline: VexFlowMeasureRepeat[] = [];
  private metronomePlacements: IMetronomePlacement[] = [];
  private readonly staffLinesWithVoltas: Set<StaffLine> = new Set<StaffLine>();
  /** The largest visible staff scale, at least 1, see VexFlowMeasure.RepeatLayoutScale. Set at the start of each layout. */
  private repeatLayoutScale: number = 1;
  /** Whether a visible staff has a scale other than 1 in this layout, see VexFlowMusicSystem.alignNoteStarts(). */
  private hasScaledStaff: boolean = false;

  constructor(rules: EngravingRules) {
    super();
    this.rules = rules;
    // per instance, not static: see EngravingRules.SymbolFactory. A factory set by the app is kept.
    if (!this.rules.SymbolFactory) {
      this.rules.SymbolFactory = new VexFlowGraphicalSymbolFactory();
    }
    if (!this.rules.TextMeasurer) {
      // rules that weren't created by an OSMD instance, which sets its rules' measurer (per instance, not static:
      //   see EngravingRules.TextMeasurer)
      this.rules.TextMeasurer = new VexFlowTextMeasurer(this.rules);
    }
    this.stafflineNoteCalculator = new VexflowStafflineNoteCalculator(this.rules);
  }

  /** Creates the graphical measures, staff entries and notes, with this instance's VexFlow settings (see
   *  VexFlowConverter.applyRulesToVexFlow()): the VexFlow notes get their glyph scale when they are created.
   */
  public prepareGraphicalMusicSheet(): void {
    VexFlowConverter.applyRulesToVexFlow(this.rules);
    super.prepareGraphicalMusicSheet();
  }

  /** Calculates the layout, with this instance's VexFlow settings (see VexFlowConverter.applyRulesToVexFlow()):
   *  another OSMD instance on the page may have set its own since this one's last layout.
   */
  public calculate(): void {
    VexFlowConverter.applyRulesToVexFlow(this.rules);
    super.calculate();
  }

  protected clearRecreatedObjects(): void {
    super.clearRecreatedObjects();
    this.stafflineNoteCalculator = new VexflowStafflineNoteCalculator(this.rules);
    // Reset the measure-to-measure carry state of the lyrics/chord symbol elongation calculation:
    // it is rebuilt during each render's width calculation, but without the reset, the trailing
    // overflow of the last lyric measure leaked into the *next* render's first measures
    // (when no later measure with staff entries overwrote it), making re-renders elongate
    // slightly differently than the first render.
    this.previousLyricOverflowsByStaff.clear();
    this.previousChordOverflowsByStaff.clear();
    this.metronomePlacements = [];
    this.dashSpace = undefined;
    this.updateStaffScaleSummary();
    for (const graphicalMeasures of this.graphicalMusicSheet.MeasureList) {
      for (const graphicalMeasure of graphicalMeasures) {
        if (graphicalMeasure) {
          (<VexFlowMeasure>graphicalMeasure).RepeatLayoutScale = this.repeatLayoutScale;
          if (graphicalMeasure.StaffScaleAlternative) {
            (<VexFlowMeasure>graphicalMeasure.StaffScaleAlternative).RepeatLayoutScale = this.repeatLayoutScale;
          }
        }
        (<VexFlowMeasure>graphicalMeasure)?.clean();
        (<VexFlowMeasure>graphicalMeasure?.StaffScaleAlternative)?.clean();
      }
    }
  }

  /** Sets repeatLayoutScale and hasScaledStaff for this layout. Score-wide, not per system: with a <staff-size> change, a
   *  system with every staff at scale 1 still gets the room for scaled staves. That is safe, only less compact.
   */
  private updateStaffScaleSummary(): void {
    this.repeatLayoutScale = 1;
    for (const staff of this.graphicalMusicSheet.ParentMusicSheet.Staves) {
      if (staff.isVisible()) {
        this.repeatLayoutScale = Math.max(this.repeatLayoutScale, ...staff.getEffectiveScales(this.rules));
      }
    }
    // the same test as MusicSystemBuilder's, which reserved the room for the aligned note starts
    this.hasScaledStaff = this.graphicalMusicSheet.ParentMusicSheet.hasScaledVisibleStaff(this.rules);
  }

  /** The lyric and chord symbol overflows that calculateMeasureWidthFromStaffEntries() carries to the next measure. */
  protected saveMeasureWidthCarryState(): IMeasureWidthCarryState {
    const copy: (map: Map<Staff, number[]>) => Map<Staff, number[]> = (map: Map<Staff, number[]>): Map<Staff, number[]> =>
      new Map(Array.from(map.entries()).map(([key, value]): [Staff, number[]] => [key, value.slice()]));
    return { lyrics: copy(this.previousLyricOverflowsByStaff), chords: copy(this.previousChordOverflowsByStaff) };
  }

  protected restoreMeasureWidthCarryState(state: IMeasureWidthCarryState): void {
    this.previousLyricOverflowsByStaff.clear();
    state.lyrics.forEach((value: number[], key: Staff) => this.previousLyricOverflowsByStaff.set(key, value));
    this.previousChordOverflowsByStaff.clear();
    state.chords.forEach((value: number[], key: Staff) => this.previousChordOverflowsByStaff.set(key, value));
  }

  protected formatMeasures(): void {
    if (this.hasScaledStaff) {
      for (const system of this.musicSystems) {
        (system as VexFlowMusicSystem).alignNoteStarts();
      }
    }
    // let totalFinalizeBeamsTime: number = 0;
    this.formatMeasuresFormats = new Map<SourceMeasure, IVerticalMeasureFormat>();
    for (const verticalMeasureList of this.graphicalMusicSheet.MeasureList) {
      if (!verticalMeasureList || !verticalMeasureList[0]) {
        continue;
      }
      const firstVisibleMeasure: VexFlowMeasure = verticalMeasureList.find(measure => measure?.isVisible()) as VexFlowMeasure;
      // first measure has formatting method as lambda function object, but formats all measures. TODO this could be refactored
      firstVisibleMeasure.format(this.formatMeasuresFormats); // (records the format, see formatMeasuresFormats)
      for (const measure of verticalMeasureList) {
        for (const staffEntry of measure.staffEntries) {
          (<VexFlowStaffEntry>staffEntry).calculateXPosition();
        }
        // const t0: number = performance.now();
        if (true || this.beamsNeedUpdate) {
          // finalizeBeams takes a few milliseconds, so we can save some performance here sometimes,
          // but we'd have to check for every setting change that would affect beam rendering. See #843
          (measure as VexFlowMeasure).finalizeBeams(); // without this, when zooming a lot (e.g. 250%), beams keep their old, now wrong slope.
          // totalFinalizeBeamsTime += performance.now() - t0;
          // console.log("Total calls to finalizeBeams in VexFlowMusicSheetCalculator took " + totalFinalizeBeamsTime + " milliseconds.");
        }
      }
    }
    this.beamsNeedUpdate = false;
    this.prepareMeasureRepeats();
  }

  /** Assigns repeat signs after fully written-out measures establish widths and system breaks. */
  private prepareMeasureRepeats(): void {
    this.measureRepeatUnitsPendingSkyline = [];
    // Index measures by staff and clear repeat assignments from prior renders.
    const measuresByStaff: Map<number, Map<SourceMeasure, VexFlowMeasure>> = new Map<number, Map<SourceMeasure, VexFlowMeasure>>();
    for (const verticalMeasures of this.graphicalMusicSheet.MeasureList) {
      for (const measure of verticalMeasures) {
        if (!(measure instanceof VexFlowMeasure)) {
          continue; // e.g. undefined for a multi-rest-collapsed staff
        }
        measure.MeasureRepeat = undefined;
        const staffIndex: number = measure.ParentStaff.idInMusicSheet;
        let byMeasure: Map<SourceMeasure, VexFlowMeasure> = measuresByStaff.get(staffIndex);
        if (!byMeasure) {
          byMeasure = new Map<SourceMeasure, VexFlowMeasure>();
          measuresByStaff.set(staffIndex, byMeasure);
        }
        byMeasure.set(measure.parentSourceMeasure, measure);
      }
    }
    // An incremental render (OpenSheetMusicDisplay.renderNext()) lays the sheet out from the first measure render() draws to the
    //   end of the batch and draws only complete systems, which hold all their units and the patterns before them, like in render().
    //   (A unit reaching past the end of the batch, see tryCreateMeasureRepeat(), is in the last system, which isn't drawn yet.)
    if (!this.rules.RenderMeasureRepeats) {
      return;
    }

    const sourceMeasures: SourceMeasure[] = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures;
    const staffIndicesWithDeclarations: Set<number> = new Set<number>();
    for (const sourceMeasure of sourceMeasures) {
      for (const staffIndex of sourceMeasure.MeasureRepeatInstructions.keys()) {
        staffIndicesWithDeclarations.add(staffIndex);
      }
    }
    for (const staffIndex of staffIndicesWithDeclarations) {
      const byMeasure: Map<SourceMeasure, VexFlowMeasure> = measuresByStaff.get(staffIndex);
      if (!byMeasure) {
        continue;
      }
      const wavyLineRanges: {start: number, end: number}[] = this.findWavyLineRanges(sourceMeasures, staffIndex);
      for (const unit of VexFlowMusicSheetCalculator.findMeasureRepeatUnits(sourceMeasures, staffIndex)) {
        this.tryCreateMeasureRepeat(sourceMeasures, byMeasure, staffIndex, unit, wavyLineRanges);
      }
    }
  }

  /** Groups each staff's contiguous valid repeat declarations into complete units. */
  private static findMeasureRepeatUnits(measures: SourceMeasure[], staffIndex: number):
      {unitStart: number, length: number, slashes: number}[] {
    const units: {unitStart: number, length: number, slashes: number}[] = [];
    let active: MeasureRepeatInstruction;
    let runStart: number = 0;
    const closeRun: (runEnd: number) => void = (runEnd: number): void => {
      if (!active) {
        return;
      }
      for (let unitStart: number = runStart; unitStart + active.measures <= runEnd; unitStart += active.measures) {
        units.push({unitStart, length: active.measures, slashes: active.slashes});
      }
    };
    for (let index: number = 0; index < measures.length; index++) {
      const declarations: MeasureRepeatInstruction[] = measures[index].MeasureRepeatInstructions.get(staffIndex);
      if (!declarations || declarations.length === 0) {
        continue;
      }
      closeRun(index); // any declaration (valid or not) ends the previous run right before this measure
      active = declarations.length === 1 && declarations[0].type === MeasureRepeatType.Start ? declarations[0] : undefined;
      runStart = index;
    }
    closeRun(measures.length);
    return units;
  }

  /** Assigns a repeat sign when its unit and referenced pattern are visible and abbreviable. */
  private tryCreateMeasureRepeat(sourceMeasures: SourceMeasure[], byMeasure: Map<SourceMeasure, VexFlowMeasure>, staffIndex: number,
      unit: {unitStart: number, length: number, slashes: number}, wavyLineRanges: {start: number, end: number}[]): void {
    if (unit.unitStart < this.rules.MinMeasureToDrawIndex || unit.unitStart + unit.length - 1 > this.rules.MaxMeasureToDrawIndex) {
      // Avoid assignments to measures outside the current draw range.
      return;
    }
    const unitMeasures: VexFlowMeasure[] = [];
    for (let i: number = 0; i < unit.length; i++) {
      const graphicalMeasure: VexFlowMeasure = byMeasure.get(sourceMeasures[unit.unitStart + i]);
      if (!graphicalMeasure) {
        return;
      }
      unitMeasures.push(graphicalMeasure);
    }
    if (unitMeasures.some((measure: VexFlowMeasure): boolean => measure.isTabMeasure)) {
      return;
    }
    // A repeat sign requires every unit measure in one staff line.
    const staffLine: StaffLine = unitMeasures[0].ParentStaffLine;
    if (!staffLine || unitMeasures.some((measure: VexFlowMeasure): boolean => measure.ParentStaffLine !== staffLine)) {
      return;
    }
    const referenceStart: number = unit.unitStart - unit.length;
    if (referenceStart < 0) {
      return;
    }
    if (referenceStart < this.rules.MinMeasureToDrawIndex) {
      // The referenced pattern must be in the current draw range.
      return;
    }
    // The referenced pattern must be visible; it may be in another system.
    for (let i: number = 0; i < unit.length; i++) {
      if (!byMeasure.get(sourceMeasures[referenceStart + i])?.ParentStaffLine) {
        return;
      }
    }
    if (!VexFlowMusicSheetCalculator.canAbbreviateMeasureRepeatUnit(sourceMeasures, staffIndex, unit.unitStart, unit.length, wavyLineRanges)) {
      return;
    }
    const display: VexFlowMeasureRepeat = new VexFlowMeasureRepeat(unitMeasures, unit.slashes);
    if (unit.length > 1) {
      this.measureRepeatUnitsPendingSkyline.push(display);
    }
    for (const measure of unitMeasures) {
      measure.MeasureRepeat = display;
    }
  }

  /** Whether the unit can hide its notes without losing instructions, lyrics or connections to visible notation. */
  private static canAbbreviateMeasureRepeatUnit(sourceMeasures: SourceMeasure[], staffIndex: number, unitStart: number, length: number,
      wavyLineRanges: {start: number, end: number}[]): boolean {
    const previousMeasure: SourceMeasure = sourceMeasures[unitStart - 1];
    if (previousMeasure?.LastInstructionsStaffEntries[staffIndex]?.Instructions.length) {
      return false;
    }
    if (VexFlowMusicSheetCalculator.hasIncomingLyricExtender(sourceMeasures, unitStart, staffIndex)) {
      return false;
    }
    const unitMeasures: SourceMeasure[] = sourceMeasures.slice(unitStart, unitStart + length);
    const unitSet: Set<SourceMeasure> = new Set<SourceMeasure>(unitMeasures);
    for (let measureIndex: number = 0; measureIndex < unitMeasures.length; measureIndex++) {
      const measure: SourceMeasure = unitMeasures[measureIndex];
      if (measure.isReducedToMultiRest) {
        return false;
      }
      if (measure.FirstInstructionsStaffEntries[staffIndex]?.Instructions.length) {
        return false;
      }
      // Check advance instructions at internal unit barlines.
      if (measureIndex < unitMeasures.length - 1 && measure.LastInstructionsStaffEntries[staffIndex]?.Instructions.length) {
        return false;
      }
      const staffEntries: SourceStaffEntry[] = measure.getEntriesPerStaff(staffIndex);
      for (let entryIndex: number = 0; entryIndex < staffEntries.length; entryIndex++) {
        const sourceStaffEntry: SourceStaffEntry = staffEntries[entryIndex];
        // Preserve instructions inside a measure.
        if (entryIndex > 0 && sourceStaffEntry.Instructions.length) {
          return false;
        }
        for (const voiceEntry of sourceStaffEntry.VoiceEntries) {
          if (voiceEntry.IsGrace || !voiceEntry.LyricsEntries.isEmpty()) {
            return false;
          }
          for (const note of voiceEntry.Notes) {
            if (VexFlowMusicSheetCalculator.measureRepeatNoteCrosses(note, staffIndex, unitSet)) {
              return false;
            }
          }
        }
      }
    }
    const unitStartIndex: number = unitMeasures[0].measureListIndex;
    const unitEndIndex: number = unitMeasures[unitMeasures.length - 1].measureListIndex;
    if (wavyLineRanges.some((range: {start: number, end: number}): boolean =>
        range.start <= unitEndIndex && range.end >= unitStartIndex)) {
      return false;
    }
    return true;
  }

  /** Scan backwards to a rest-only entry or a lyric in any verse, matching calculateLyricExtend()'s forward scan. */
  private static hasIncomingLyricExtender(sourceMeasures: SourceMeasure[], unitStart: number, staffIndex: number): boolean {
    for (let measureIndex: number = unitStart - 1; measureIndex >= 0; measureIndex--) {
      const staffEntries: SourceStaffEntry[] = sourceMeasures[measureIndex].getEntriesPerStaff(staffIndex);
      for (let entryIndex: number = staffEntries.length - 1; entryIndex >= 0; entryIndex--) {
        const sourceStaffEntry: SourceStaffEntry = staffEntries[entryIndex];
        if (sourceStaffEntry.hasOnlyRests) {
          return false;
        }
        let hasExtend: boolean = false;
        let hasLyrics: boolean = false;
        for (const voiceEntry of sourceStaffEntry.VoiceEntries) {
          voiceEntry.LyricsEntries.forEach((_verse: string, lyricsEntry: LyricsEntry): void => {
            hasLyrics = true;
            hasExtend = hasExtend || lyricsEntry.extend;
          });
        }
        if (hasLyrics) {
          return hasExtend;
        }
      }
    }
    return false;
  }

  /** Whether a connection leaves this staff's unit, or a slur has an unattached end that may reach the barline. */
  private static measureRepeatNoteCrosses(note: Note, staffIndex: number, unitMeasures: Set<SourceMeasure>): boolean {
    const escapes: (other: Note) => boolean = (other: Note): boolean =>
      !!other && (!unitMeasures.has(other.SourceMeasure) || other.ParentStaff?.idInMusicSheet !== staffIndex);
    if (note.NoteTie?.Notes.some(escapes)) {
      return true;
    }
    if (note.NoteBeam?.Notes.some(escapes)) {
      return true;
    }
    if (note.NoteTuplets.some((tuplet: Tuplet): boolean => tuplet.Notes.some((group: Note[]): boolean => group.some(escapes)))) {
      return true;
    }
    if (note.Arpeggio?.notes.some(escapes)) {
      return true;
    }
    if (note.NoteSlurs?.some((slur: Slur): boolean => slur.HasUnattachedEnd || escapes(slur.StartNote) || escapes(slur.EndNote))) {
      return true;
    }
    const gliss: Glissando = note.NoteGlissando;
    if (gliss && (escapes(gliss.StartNote) || escapes(gliss.EndNote))) {
      return true;
    }
    const tremolo: TremoloBetweenNotes = note.TremoloInfo?.tremoloBetweenNotes;
    if (tremolo && (escapes(tremolo.startNote) || escapes(tremolo.stopNote))) {
      return true;
    }
    return false;
  }

  /** Collects trill wavy-line ranges for this staff. */
  private findWavyLineRanges(sourceMeasures: SourceMeasure[], staffIndex: number): {start: number, end: number}[] {
    const ranges: {start: number, end: number}[] = [];
    for (const measure of sourceMeasures) {
      const expressions: MultiExpression[] = measure.StaffLinkedExpressions[staffIndex];
      if (!expressions) {
        continue;
      }
      for (const multiExpression of expressions) {
        const wavyLine: WavyLine = multiExpression.WavyLineStart;
        if (!wavyLine) {
          continue;
        }
        const endMeasure: SourceMeasure = wavyLine.ParentEndMultiExpression?.SourceMeasureParent;
        // An unclosed wavy line is drawn from the first rendered measure, even before its declaration.
        ranges.push({start: endMeasure ? measure.measureListIndex : 0, end: endMeasure ? endMeasure.measureListIndex : Number.MAX_SAFE_INTEGER});
      }
    }
    return ranges;
  }

  /** Reserve after calculateSkyBottomLines() replaces the skyline and before measure numbers are placed above it. */
  protected reserveSkyBottomLinesForCrossStaffBeams(): void {
    if (!this.rules.RenderCrossStaffBeams) {
      return;
    }
    for (const system of this.musicSystems) {
      for (const staffLine of system.StaffLines) {
        for (const measure of staffLine.Measures) {
          if (measure instanceof VexFlowMeasure) {
            measure.reserveCrossStaffBeamSpace();
          }
        }
      }
    }
  }

  protected reserveSkylineForMeasureRepeats(): void {
    for (const display of this.measureRepeatUnitsPendingSkyline) {
      display.reserveSkyline();
    }
  }

  //protected clearSystemsAndMeasures(): void {
  //    for (let measure of measures) {
  //
  //    }
  //}

  /**
   * Calculates the x layout of the staff entries within the staff measures belonging to one source measure.
   * All staff entries are x-aligned throughout all vertically aligned staff measures.
   * This method is called within calculateXLayout.
   * The staff entries are aligned with minimum needed x distances.
   * The MinimumStaffEntriesWidth of every measure will be set - needed for system building.
   * Prepares the VexFlow formatter for later formatting
   * Does not calculate measure width from lyrics (which is called from MusicSheetCalculator)
   * @param measures
   * @returns the minimum required x width of the source measure (=list of staff measures)
   */
  protected calculateMeasureXLayout(measures: GraphicalMeasure[]): number {
    const visibleMeasures: GraphicalMeasure[] = [];
    for (const measure of measures) {
      if (measure?.isVisible()) { // if we don't check for visibility, invisible parts affect layout (#1444)
        visibleMeasures.push(measure);
      }
    }
    if (visibleMeasures.length === 0) { // e.g. after Multiple Rest measures (VexflowMultiRestMeasure)
      return 0;
    }
    measures = visibleMeasures;

    // Format the voices
    const allVoices: VF.Voice[] = [];
    const formatter: VF.Formatter = new VF.Formatter({
      // maxIterations: 2,
      softmaxFactor: this.rules.SoftmaxFactorVexFlow // this setting is only applied in Vexflow 3.x. also this needs @types/vexflow ^3.0.0
    });

    let maxStaffEntries: number = measures[0].staffEntries.length;
    let maxStaffEntriesPlusAccidentals: number = 1;
    for (const measure of measures) {
      if (!measure) {
        continue;
      }
      let measureAccidentals: number = 0;
      for (const staffEntry of measure.staffEntries) {
        measureAccidentals += (staffEntry as VexFlowStaffEntry).setMaxAccidentals(); // staffEntryAccidentals
      }
      // TODO the if is a TEMP change to show pure diff for pickup measures, should be done for all measures, but increases spacing
      if (measure.parentSourceMeasure.ImplicitMeasure) {
        maxStaffEntries = Math.max(measure.staffEntries.length, maxStaffEntries);
        maxStaffEntriesPlusAccidentals = Math.max(measure.staffEntries.length + measureAccidentals, maxStaffEntriesPlusAccidentals);
      }
      const mvoices: { [voiceID: number]: VF.Voice } = (measure as VexFlowMeasure).vfVoices;
      const voices: VF.Voice[] = [];
      for (const voiceID in mvoices) {
        if (mvoices.hasOwnProperty(voiceID)) {
          const mvoice: any = mvoices[voiceID];
          if (measure.hasOnlyRests && !mvoice.ticksUsed.equals(mvoice.totalTicks)) {
            // fix layouting issues with whole measure rests in one staff and notes in other. especially in 12/8 rthythm (#1187)
            mvoice.ticksUsed = mvoice.totalTicks;
            // Vexflow 1.2.93: needs VexFlowPatch for formatter.js (see #1187)
          }
          voices.push(mvoice);
          allVoices.push(mvoice);
        }
      }

      if (voices.length === 0) {
        log.debug("Found a measure with no voices. Continuing anyway.", mvoices);
        // no need to log this, measures with no voices/notes are fine. see OSMDOptions.fillEmptyMeasuresWithWholeRest
        continue;
      }
      // Reset formatting state left over from a previous render on the (reused) VexFlow notes back
      // to its initial values, so that all calculations read the same state on every render - it is
      // recalculated during each render anyway, but partly later than some readers:
      // - center_x_shift (only set for center-aligned tickables, i.e. whole measure rests):
      //   read by the early VexFlowStaffEntry.calculateXPosition() call below (Note.getAbsoluteX()).
      //   Without the reset, a re-render reads the previous render's centered whole rest position
      //   there, where the first render read the unshifted one - making e.g. the lyrics/chord symbol
      //   elongation of the following measures (and thus the whole layout) differ from the first render.
      // - the beam-applied stem extension: the beams recalculate it when a render first draws the measure
      //   (VexFlowMeasure.postFormatBeams(), before the notes, with the same reset in the VexFlowPatch
      //   beam.js postFormat fix for #1636). That is after the early VexFlowStaffEntry.calculateXPosition()
      //   call below, whose voice entry bounding boxes include the stems (StaveNote.getBoundingBox()), so
      //   without the reset, a re-render would read the previous render's extended stems there.
      // - TabNote widths: TabNote.setStave() re-measures the fret text width once a stave has a
      //   rendering context, i.e. during the draws at the end of a render. updateWidth() restores
      //   the construction-time width (from VexFlow's glyph table, or the configured fret font measurer),
      //   which is what the first render's width calculation saw.
      // - stemExtensionOverride: StaveNote.format()'s voice-collision handling shortens stems via
      //   setStemLength() during a render. Restore the value it had before the first render
      //   (usually none - but e.g. the tremolo-between-notes stem lengthening of VexFlowConverter
      //   sets it at creation, which must survive), snapshotted on the first render.
      // - stem direction and renderFlag: the same voice-collision handling turns the stem of one of two
      //   unison notes with stems in the same direction down (setStemDirection()) after lengthening the
      //   other one's stem, and hides the flag of one of two colliding notes (renderFlag), but never
      //   back. Restore both as snapshotted on the first render - otherwise a re-render would find the
      //   stems in different directions, not lengthen the other stem, and e.g. slope its beam differently.
      // - rest positions: StaveNote.format()'s shiftRestVertical() moves colliding rests
      //   *relative* to their current line (possibly several times during the first render's
      //   format passes), and the moved line persists on the VexFlow note - so a re-render
      //   would move them even further. Freeze the rests at their converged first-render
      //   positions instead (same pattern as the existing shiftRestVerticalDisabled
      //   workaround for ledger-lined rests; centerRest() is absolute, i.e. harmless).
      // - x_shift, and the y_shift of augmentation dots: StaveNote.format() shifts one of two colliding
      //   unison notes aside (setXShift()) and lifts the other one's dots above it (setYShift()), but never
      //   back. Restore the x_shift it had before the first render (usually 0, VexFlowConverter shifts whole
      //   rests), snapshotted on the first render, and the dots' 0 - otherwise notes that aren't staggered
      //   anymore, e.g. after PrintObject changed hiddenUnisonBaseHead (below), would stay shifted.
      // - dot_shiftY of augmentation dots: Dot.format() sets it for the dot of a note, but adds to it for the dot of
      //   a rest (whose value starts at the rest glyph's dot position), e.g. half a staff space up after a dotted note
      //   on a line at the same time, on each of the two formats of a render. Restore the value it had before the
      //   first render, snapshotted on the first render - otherwise the dot of e.g. a dotted rest below a dotted note
      //   moved up by a staff space with every re-render.
      // - delayXShift of delayed ornaments (e.g. a turn between two notes): Ornament.getRenderXY() calculates it from the
      //   distance to the next note when it is first called (by draw(), or before, by getExtent()) and keeps it. Unset it, so that the next draw calculates it
      //   for the current layout - otherwise the turn kept its distance of the previous layout, e.g. after a resize.
      // - the y_shift of articulations and ornaments: GraphicalSlur.placeArticulationsOutside() moves an accent, a fermata or a
      //   trill at the start or end of a slur beyond it, and raiseTrillMark() raises a trill to its raised wavy line. Restore
      //   the value it had before the first render, snapshotted on the first render - otherwise a re-render would start from
      //   the moved position, in the skyline too.
      for (const voice of voices) {
        for (const tickable of voice.getTickables()) {
          const note: any = tickable as any;
          note.center_x_shift = 0;
          if (note.osmdInitialXShift === undefined) {
            note.osmdInitialXShift = note.x_shift ?? 0; // first render: snapshot
            for (const modifier of note.modifiers ?? []) {
              const category: string = modifier.getCategory?.();
              if (category === "dots") {
                modifier.osmdInitialDotShiftY = modifier.dot_shiftY; // first render: snapshot
              } else if (category === "articulations" || category === "ornaments") {
                modifier.osmdInitialYShift = modifier.y_shift; // first render: snapshot
              }
            }
          } else {
            note.x_shift = note.osmdInitialXShift;
            for (const modifier of note.modifiers ?? []) {
              if (modifier.getCategory?.() === "dots") {
                modifier.setYShift(0);
                if (modifier.osmdInitialDotShiftY !== undefined) {
                  modifier.setDotShiftY(modifier.osmdInitialDotShiftY);
                }
              } else if (modifier.getCategory?.() === "ornaments") {
                modifier.delayXShift = undefined; // a delayed ornament (e.g. turn) caches its x shift on its first draw
              }
              if (modifier.osmdInitialYShift !== undefined) { // an articulation's or an ornament's
                modifier.setYShift(modifier.osmdInitialYShift);
              }
            }
          }
          if (note.osmdInitialStemExtensionOverride === undefined) {
            note.osmdInitialStemExtensionOverride = note.stemExtensionOverride ?? null; // first render: snapshot
            note.osmdInitialStemDirection = note.getStemDirection?.();
            note.osmdInitialRenderFlag = note.renderFlag;
          } else {
            note.stemExtensionOverride = note.osmdInitialStemExtensionOverride;
            if (note.osmdInitialRenderFlag !== undefined) {
              note.renderFlag = note.osmdInitialRenderFlag;
            }
            if (note.osmdInitialStemDirection !== undefined && note.getStemDirection() !== note.osmdInitialStemDirection) {
              const beam: VF.Beam = note.beam; // setStemDirection() detaches the note from its beam, which the formatting reads
              note.setStemDirection(note.osmdInitialStemDirection);
              note.beam = beam;
            }
            if (note.isRest?.()) {
              note.shiftRestVerticalDisabled = true; // re-render: freeze rest at its current position
            }
          }
          if (note.stem && note.getStemExtension) {
            note.stem.setExtension(note.getStemExtension());
          }
          if (note.updateWidth && note.glyphs) { // TabNote
            note.updateWidth();
          }
        }
      }
      // Tell the patched StaveNote.format() which notes have a hidden note on their base line that shares the
      // visible head of another voice's unison note, so that it doesn't stagger that head beside the visible one
      // (VexFlowPatch stavenote.js mergeableUnison()). Set on each render, PrintObject can change between renders.
      for (const staffEntry of measure.staffEntries) {
        for (const gve of staffEntry.graphicalVoiceEntries) {
          const vfStaveNote: any = (gve as VexFlowVoiceEntry).vfStaveNote;
          if (vfStaveNote && gve.notes.length > 0) {
            const baseNote: GraphicalNote = gve.notes.reduce(
              (lowest: GraphicalNote, note: GraphicalNote) => note.staffLine < lowest.staffLine ? note : lowest);
            vfStaveNote.hiddenUnisonBaseHead = baseNote.sourceNote.sharesNoteheadWithVisibleUnisonNote();
          }
        }
      }
      // all voices that belong to one stave are collectively added to create a common context in VexFlow.
      formatter.joinVoices(voices);
    }

    let minStaffEntriesWidth: number = 12; // a typical measure has roughly a length of 3*StaffHeight (3*4 = 12)
    const parentSourceMeasure: SourceMeasure = measures[0].parentSourceMeasure;
    // the voicing space bonus addition makes the voicing more relaxed. With a bonus of 0 the notes are basically completely squeezed together.
    const staffEntryFactor: number = 0.3;

    if (allVoices.length > 0) {
      minStaffEntriesWidth = formatter.preCalculateMinTotalWidth(allVoices) / unitInPixels
      * this.rules.VoiceSpacingMultiplierVexflow
      + this.rules.VoiceSpacingAddendVexflow
      + maxStaffEntries * staffEntryFactor; // TODO use maxStaffEntriesPlusAccidentals here as well, adjust spacing
      if (parentSourceMeasure?.ImplicitMeasure) {
        // shrink width in the ratio that the pickup measure is shorter compared to a full measure('s time signature):
        minStaffEntriesWidth = parentSourceMeasure.Duration.RealValue / parentSourceMeasure.ActiveTimeSignature.RealValue * minStaffEntriesWidth;
        // e.g. a 1/4 pickup measure in a 3/4 time signature should be 1/4 / 3/4 = 1/3 as long (a third)
        // it seems like this should be respected by staffEntries.length and preCaculateMinTotalWidth, but apparently not,
        //   without this the pickup measures were always too long.

        let barlineSpacing: number = 0;
        const measureListIndex: number = parentSourceMeasure.measureListIndex;
        if (measureListIndex > 1) {
          // only give this implicit measure more space if the previous one had a thick barline (e.g. repeat end)
          for (const gMeasure of this.graphicalMusicSheet.MeasureList[measureListIndex - 1]) {
            const endingBarStyleEnum: SystemLinesEnum = gMeasure?.parentSourceMeasure.endingBarStyleEnum;
            if (endingBarStyleEnum === SystemLinesEnum.ThinBold ||
                endingBarStyleEnum === SystemLinesEnum.DotsThinBold
            ) {
              barlineSpacing = this.rules.PickupMeasureRepetitionSpacing;
              break;
            }
          }
        }
        minStaffEntriesWidth += barlineSpacing;
        // add more than the original staffEntries scaling again: (removing it above makes it too short)
        if (maxStaffEntries > 1) { // not necessary for only 1 StaffEntry
          minStaffEntriesWidth += maxStaffEntriesPlusAccidentals * staffEntryFactor * 1.5; // don't scale this for implicit measures
          // in fact overscale it, this needs a lot of space the more staffEntries (and modifiers like accidentals) there are
        } else if (measureListIndex > 1 && maxStaffEntries === 1) {
          // do this also for measures not after repetitions:
          minStaffEntriesWidth += this.rules.PickupMeasureSpacingSingleNoteAddend;
        }
        minStaffEntriesWidth *= this.rules.PickupMeasureWidthMultiplier;
      }

        // TODO this could use some fine-tuning. currently using *1.5 + 1 by default, results in decent spacing.
      // firstMeasure.formatVoices = (w: number) => {
      //     formatter.format(allVoices, w);
      // };
      MusicSheetCalculator.setMeasuresMinStaffEntriesWidth(measures, minStaffEntriesWidth);

      const formatVoicesDefault: (w: number, p: VexFlowMeasure) => void = (w, p) => {
        formatter.formatToStave(allVoices, p.getVFStave());
      };
      const formatVoicesAlignRests: (w: number,  p: VexFlowMeasure) => void = (w, p) => {
        formatter.formatToStave(allVoices, p.getVFStave(), {
          align_rests: true,
          context: undefined
        });
      };

      for (const measure of measures) {
        // determine whether to align rests
        if (this.rules.AlignRests === AlignRestOption.Never) {
          (measure as VexFlowMeasure).formatVoices = formatVoicesDefault;
        } else if (this.rules.AlignRests === AlignRestOption.Always) {
          (measure as VexFlowMeasure).formatVoices = formatVoicesAlignRests;
        } else if (this.rules.AlignRests === AlignRestOption.Auto) {
          let alignRests: boolean = false;
          for (const staffEntry of measure.staffEntries) {
            let collidableVoiceEntries: number = 0;
            let numberOfRests: number = 0;
            for (const voiceEntry of staffEntry.graphicalVoiceEntries) {
              if (!voiceEntry.parentVoiceEntry.IsGrace) {
                if (voiceEntry && voiceEntry.notes && voiceEntry.notes[0] && voiceEntry.notes[0].sourceNote) {// TODO null chaining, TS 3.7
                  if (voiceEntry.notes[0].sourceNote.isVisible()) { // only respect collision when not invisible
                    collidableVoiceEntries++;
                  }
                }
              }
              if (voiceEntry && voiceEntry.notes && voiceEntry.notes[0] && voiceEntry.notes[0].sourceNote) {// TODO null chaining, TS 3.7
                if (voiceEntry.notes[0].sourceNote.isRest() && voiceEntry.notes[0].sourceNote.isVisible()) {
                  numberOfRests++; // only align rests if there is actually a rest (which could collide)
                }
              }
              if (collidableVoiceEntries > 1 && numberOfRests >= 1) {
                // TODO could add further checks like if any of the already checked voice entries actually collide
                alignRests = true;
                break;
              }
            }
            if (alignRests) {
              break;
            }
          }

          // set measure's format function
          if (alignRests) {
            (measure as VexFlowMeasure).formatVoices = formatVoicesAlignRests;
          } else {
            (measure as VexFlowMeasure).formatVoices = formatVoicesDefault;
          }
        }

        // format first measure with minimum width
        if (measure === measures[0]) {
          const vexflowMeasure: VexFlowMeasure = (measure as VexFlowMeasure);
          // prepare format function for voices, will be called later for formatting measure again
          //vexflowMeasure.formatVoices = formatVoicesDefault;

          // format now for minimum width, calculateMeasureWidthFromLyrics later
          vexflowMeasure.formatVoices(minStaffEntriesWidth * unitInPixels, vexflowMeasure);
        } else {
          //(measure as VexFlowMeasure).formatVoices = undefined;
          // TODO why was the formatVoices function disabled for other measures? would now disable the new align rests option.
        }
      }
    }

    for (const graphicalMeasure of measures) {
      if (!graphicalMeasure) {
        continue;
      }
      for (const staffEntry of graphicalMeasure.staffEntries) {
        // here the measure modifiers are not yet set, therefore the begin instruction width will be empty
        (<VexFlowStaffEntry>staffEntry).calculateXPosition();
      }
    }
    //Can't quite figure out why, but this is the calculation that needs redone to have consistent rendering.
    //The first render of a sheet vs. subsequent renders are calculated differently by vexflow without this re-joining of the voices
    for (const measure of measures) {
      if (!measure) {
        continue;
      }
      const mvoices: { [voiceID: number]: VF.Voice } = (measure as VexFlowMeasure).vfVoices;
      const voices: VF.Voice[] = [];
      for (const voiceID in mvoices) {
        if (mvoices.hasOwnProperty(voiceID)) {
          voices.push(mvoices[voiceID]);
        }
      }

      if (voices.length === 0) {
        log.debug("Found a measure with no voices. Continuing anyway.", mvoices);
        // no need to log this, measures with no voices/notes are fine. see OSMDOptions.fillEmptyMeasuresWithWholeRest
        continue;
      }
      // all voices that belong to one stave are collectively added to create a common context in VexFlow.
      formatter.joinVoices(voices);
    }

    // calculateMeasureWidthFromLyrics() will be called from MusicSheetCalculator after this
    return minStaffEntriesWidth;
  }

  private calculateElongationFactor(containers: (GraphicalLyricEntry|GraphicalChordSymbolContainer)[], staffEntry: GraphicalStaffEntry, lastEntryDict: any,
                                    oldMinimumStaffEntriesWidth: number, elongationFactorForMeasureWidth: number,
                                    measureNumber: number, oldMinSpacing: number, nextMeasureOverlap: number): number {
    let newElongationFactorForMeasureWidth: number = elongationFactorForMeasureWidth;
    let currentContainerIndex: number = 0;

    let needsDashSpaceAtEnd: boolean = false;
    for (const container of containers) {
      const scale: number = staffEntry.parentMeasure.getStaffScale(this.rules);
      const alignment: TextAlignmentEnum = container.GraphicalLabel.Label.textAlignment;
      let minSpacing: number = oldMinSpacing;

      let overlapAllowedIntoNextMeasure: number = nextMeasureOverlap * scale;
      needsDashSpaceAtEnd = false;

      if (container instanceof GraphicalLyricEntry && container.ParentLyricWord) {
        // spacing for multi-syllable words
        if (container.LyricsEntry.SyllableIndex > 0) { // syllables after first
          // give a little more spacing for dash between syllables
          minSpacing = this.rules.BetweenSyllableMinimumDistance;
          if (TextAlignment.IsCenterAligned(alignment)) {
            minSpacing += 1.0; // TODO check for previous lyric alignment too. though center is not standard
            // without this, there's not enough space for dashes between long syllables on eighth notes
          }
        }
        const syllables: LyricsEntry[] = container.ParentLyricWord.GetLyricWord.Syllables;
        if (syllables.length > 1) {
          if (container.LyricsEntry.SyllableIndex < syllables.length - 1) {
            needsDashSpaceAtEnd = true;
            // if a middle syllable of a word, give less measure overlap into next measure, to give room for dash
            if (this.dashSpace === undefined) { // don't replace undefined check
              this.dashSpace = 1.5;
              // better method, doesn't work:
              // this.dashLength = new GraphicalLabel(new Label("-"), this.rules.LyricsHeight, TextAlignmentEnum.CenterBottom)
              //   .PositionAndShape.Size.width; // always returns 0
            }
            overlapAllowedIntoNextMeasure -= this.dashSpace * scale;
          }
        }
      }

      minSpacing *= scale;
      const bBox: BoundingBox = container instanceof GraphicalLyricEntry ? container.GraphicalLabel.PositionAndShape : container.PositionAndShape;
      const labelWidth: number = bBox.Size.width;
      const vexStaffEntry: VexFlowStaffEntry = staffEntry as VexFlowStaffEntry;
      // vexStaffEntry.calculateXPosition(false);
      // const notePosition: number = (staffEntry.graphicalVoiceEntries[0] as VexFlowVoiceEntry).vfStaveNote.getBoundingBox().getX() / unitInPixels;
      const staffEntryXPosition: number = vexStaffEntry.PositionAndShape.RelativePosition.x;
      let xPosition: number = staffEntryXPosition + bBox.BorderLeft;
      // vexStaffEntry.calculateXPosition();
      if (container instanceof GraphicalChordSymbolContainer && container.PositionAndShape.Parent.DataObject instanceof GraphicalMeasure) {
        // the parent is only the measure for whole measure rest notes with chord symbols,
        //   which should start near the beginning of the measure instead of the middle, where there is no desired staffEntry position.
        //   TODO somehow on the 2nd render, above xPosition (from VexFlowStaffEntry) is way too big (for whole measure rests).
        xPosition = this.rules.ChordSymbolWholeMeasureRestXOffset + bBox.BorderMarginLeft +
          (container.PositionAndShape.Parent.DataObject as GraphicalMeasure).beginInstructionsWidth;
      }

      if (lastEntryDict[currentContainerIndex] !== undefined) {
        if (lastEntryDict[currentContainerIndex].extend) {
          // TODO handle extend of last entry (extend is stored in lyrics entry of preceding syllable)
          // only necessary for center alignment
        }
      }

      let spacingNeededToLastContainer: number;
      let currentSpacingToLastContainer: number; // undefined for first container in measure
      if (lastEntryDict[currentContainerIndex]) {
        currentSpacingToLastContainer = xPosition - lastEntryDict[currentContainerIndex].xPosition;
        // currentSpacingToLastContainer = lastEntryDict[currentContainerIndex].bBox.Size.width;
      }

      let currentSpacingToMeasureEnd: number;
      let spacingNeededToMeasureEnd: number;
      const maxXInMeasure: number = oldMinimumStaffEntriesWidth * elongationFactorForMeasureWidth;

      if (TextAlignment.IsCenterAligned(alignment)) {
        overlapAllowedIntoNextMeasure /= 4; // reserve space for overlap from next measure. its first note can't be spaced.
        currentSpacingToMeasureEnd = maxXInMeasure - xPosition;
        spacingNeededToMeasureEnd = (labelWidth / 2) - overlapAllowedIntoNextMeasure;
        // spacing to last lyric only done if not first lyric in measure:
        if (lastEntryDict[currentContainerIndex]) {
          spacingNeededToLastContainer =
            lastEntryDict[currentContainerIndex].labelWidth / 2 + labelWidth / 2 + minSpacing;
        }
      } else if (TextAlignment.IsLeft(alignment)) {
        currentSpacingToMeasureEnd = maxXInMeasure - xPosition;
        spacingNeededToMeasureEnd = labelWidth - overlapAllowedIntoNextMeasure;
        if (lastEntryDict[currentContainerIndex]) {
          spacingNeededToLastContainer = lastEntryDict[currentContainerIndex].labelWidth + minSpacing;
        }
      }

      // get factor of how much we need to stretch the measure to space the current lyric
      let elongationFactorForMeasureWidthForCurrentContainer: number = 1;
      let elongationFactorNeededForMeasureEnd: number;
      if (currentSpacingToMeasureEnd > 0) {
        elongationFactorNeededForMeasureEnd = spacingNeededToMeasureEnd / currentSpacingToMeasureEnd;
      } else {
        // currentSpacingToMeasureEnd <= 0 happens for pickup/anacrusis measures, where the staff entry
        // sits past the staff-entries-only width because xPosition includes begin instructions (clef, key,
        // time signature) but maxXInMeasure does not. The xPosition - oldMin offset is roughly the
        // begin-instructions width. Solve for F directly: oldMin*F >= xPosition + labelWidth - overlapAllowed.
        elongationFactorNeededForMeasureEnd = (xPosition + spacingNeededToMeasureEnd) / oldMinimumStaffEntriesWidth;
      }
      let elongationFactorNeededForLastContainer: number = 1;

      if (container instanceof GraphicalLyricEntry && container.LyricsEntry) {
        if (lastEntryDict[currentContainerIndex]) { // if previous lyric needs more spacing than measure end, take that spacing
          const lastNoteDuration: Fraction = lastEntryDict[currentContainerIndex].sourceNoteDuration;
          elongationFactorNeededForLastContainer = spacingNeededToLastContainer / currentSpacingToLastContainer;
          if (lastNoteDuration.RealValue < 0.25) { // shorter than a quarter note (not by denominator: a dotted quarter is 3/8)
            elongationFactorNeededForLastContainer *= 1.1; // from 1.2 upwards, this unnecessarily bloats shorter measures
            // spacing in Vexflow depends on note duration, our minSpacing is calibrated for quarter notes
            // if we double the measure length, the distance between eighth notes only gets half of the added length
            // compared to a quarter note.
          }
        }
      } else if (lastEntryDict[currentContainerIndex]) {
        elongationFactorNeededForLastContainer =
        spacingNeededToLastContainer / currentSpacingToLastContainer;
      }

      elongationFactorForMeasureWidthForCurrentContainer = Math.max(
        elongationFactorNeededForMeasureEnd,
        elongationFactorNeededForLastContainer
      );

      newElongationFactorForMeasureWidth = Math.max(
        newElongationFactorForMeasureWidth,
        elongationFactorForMeasureWidthForCurrentContainer
      );

      let overlap: number = Math.max((spacingNeededToLastContainer - currentSpacingToLastContainer) || 0, 0);
      if (lastEntryDict[currentContainerIndex]) {
        overlap += lastEntryDict[currentContainerIndex].cumulativeOverlap;
      }

      // set up information about this lyric entry of verse j for next lyric entry of verse j
      lastEntryDict[currentContainerIndex] = {
        cumulativeOverlap: overlap,
        extend: container instanceof GraphicalLyricEntry ? container.LyricsEntry.extend : false,
        labelWidth: labelWidth,
        measureNumber: measureNumber,
        needsDashSpaceAtEnd: needsDashSpaceAtEnd,
        scale: scale,
        sourceNoteDuration: container instanceof GraphicalLyricEntry ? (container.LyricsEntry && container.LyricsEntry.Parent.Notes[0].Length) : false,
        text: container instanceof GraphicalLyricEntry ? container.LyricsEntry.Text : container.GraphicalLabel.Label.text,
        xPosition: xPosition,
      };

      currentContainerIndex++;
    }

    return newElongationFactorForMeasureWidth;
  }

  /**
   * @param previousLyricOverflows Per-verse-index array (`[verseIndex]`) holding how far the
   *   previous measure's last lyric extends past its bar line into this measure (in pre-elongation
   *   units, +dashSpace if mid-word). Used to seed lastLyricEntryDict so the first lyric in this
   *   measure is forced to leave clearance from the overhang.
   * @param previousChordOverflows Same as previousLyricOverflows but for chord symbols.
   * @returns
   *   - `factor`: regular elongation factor from within-measure spacing constraints (subject to
   *     MaximumLyricsElongationFactor cap by the caller).
   *   - `lastLyricEntryDict` / `lastChordEntryDict`: final state of the per-verse last-entry
   *     dicts after processing. The caller uses these (with the post-cap measure width) to
   *     compute the overflows passed into the next measure's call.
   */
  public calculateElongationFactorFromStaffEntries(staffEntries: GraphicalStaffEntry[], oldMinimumStaffEntriesWidth: number,
                                                  elongationFactorForMeasureWidth: number, measureNumber: number,
                                                  previousLyricOverflows?: number[],
                                                  previousChordOverflows?: number[]): {
    factor: number;
    lastLyricEntryDict: { [i: number]: any };
    lastChordEntryDict: { [i: number]: any };
  } {
    interface EntryInfo {
      cumulativeOverlap: number;
      extend: boolean;
      labelWidth: number;
      needsDashSpaceAtEnd?: boolean;
      xPosition: number;
      sourceNoteDuration: Fraction;
      text: string;
      measureNumber: number;
    }
    // holds lyrics entries for verses i
    interface EntryDict {
      [i: number]: EntryInfo;
    }

    let newElongationFactorForMeasureWidth: number = elongationFactorForMeasureWidth;

    const lastLyricEntryDict: EntryDict = {}; // holds info about last lyric entries for all verses j???
    const lastChordEntryDict: EntryDict = {}; // holds info about last chord entries for all verses j???

    // Seed dicts with previous-measure overflow as synthetic entries, so the first lyric/chord
    // in this measure is forced to leave clearance from the previous measure's overhang.
    // The synthetic entry sits at xPosition 0 with labelWidth = overflow, so for left-aligned
    // labels (the standard) the existing logic requires xPosition_first >= overflow + minSpacing.
    if (previousLyricOverflows) {
      for (let i: number = 0; i < previousLyricOverflows.length; i++) {
        const overflow: number = previousLyricOverflows[i];
        if (overflow > 0) {
          lastLyricEntryDict[i] = {
            cumulativeOverlap: 0,
            extend: false,
            labelWidth: overflow,
            measureNumber: measureNumber - 1,
            sourceNoteDuration: new Fraction(1, 4),
            text: "",
            xPosition: 0,
          };
        }
      }
    }
    if (previousChordOverflows) {
      for (let i: number = 0; i < previousChordOverflows.length; i++) {
        const overflow: number = previousChordOverflows[i];
        if (overflow > 0) {
          lastChordEntryDict[i] = {
            cumulativeOverlap: 0,
            extend: false,
            labelWidth: overflow,
            measureNumber: measureNumber - 1,
            sourceNoteDuration: new Fraction(1, 4),
            text: "",
            xPosition: 0,
          };
        }
      }
    }

    // for all staffEntries i, each containing the lyric entry for all verses at that timestamp in the measure
    for (const staffEntry of staffEntries) {
      if (staffEntry.LyricsEntries.length > 0 && this.rules.RenderLyrics) {
        newElongationFactorForMeasureWidth =
          this.calculateElongationFactor(
            staffEntry.LyricsEntries,
            staffEntry,
            lastLyricEntryDict,
            oldMinimumStaffEntriesWidth,
            newElongationFactorForMeasureWidth,
            measureNumber,
            this.rules.HorizontalBetweenLyricsDistance,
            this.rules.LyricOverlapAllowedIntoNextMeasure,
          );
      }
      if (staffEntry.graphicalChordContainers.length > 0 && this.rules.RenderChordSymbols) {
        newElongationFactorForMeasureWidth =
          this.calculateElongationFactor(
            staffEntry.graphicalChordContainers,
            staffEntry,
            lastChordEntryDict,
            oldMinimumStaffEntriesWidth,
            newElongationFactorForMeasureWidth,
            measureNumber,
            this.rules.ChordSymbolXSpacing,
            this.rules.ChordOverlapAllowedIntoNextMeasure,
          );
      }
    }

    return {
      factor: newElongationFactorForMeasureWidth,
      lastLyricEntryDict,
      lastChordEntryDict,
    };
  }

  public calculateMeasureWidthFromStaffEntries(measuresVertical: GraphicalMeasure[], oldMinimumStaffEntriesWidth: number): number {
    let elongationFactorForMeasureWidth: number = 1;

    interface PerStaffResult {
      staff: Staff;
      lastLyricEntryDict: { [i: number]: any };
      lastChordEntryDict: { [i: number]: any };
    }
    const perStaffResults: PerStaffResult[] = [];
    const visibleStaves: Set<Staff> = new Set<Staff>();

    for (const measure of measuresVertical) {
      if (!measure || measure.staffEntries.length === 0 || !measure.isVisible()) {
        continue;
      }
      const staff: Staff = measure.ParentStaff;
      visibleStaves.add(staff);
      const previousLyricOverflows: number[] = this.previousLyricOverflowsByStaff.get(staff);
      const previousChordOverflows: number[] = this.previousChordOverflowsByStaff.get(staff);

      // (measure as VexFlowMeasure).format(); // needed to get vexflow bbox / x-position
      const result: { factor: number, lastLyricEntryDict: { [i: number]: any }, lastChordEntryDict: { [i: number]: any } } =
        this.calculateElongationFactorFromStaffEntries(
          measure.staffEntries,
          oldMinimumStaffEntriesWidth,
          elongationFactorForMeasureWidth,
          measure.MeasureNumber,
          previousLyricOverflows,
          previousChordOverflows,
        );
      elongationFactorForMeasureWidth = result.factor;
      perStaffResults.push({
        staff,
        lastLyricEntryDict: result.lastLyricEntryDict,
        lastChordEntryDict: result.lastChordEntryDict,
      });
    }
    elongationFactorForMeasureWidth = Math.min(elongationFactorForMeasureWidth, this.rules.MaximumLyricsElongationFactor);
    // console.log(`elongationFactor for measure ${measuresVertical[0]?.MeasureNumber}: ${elongationFactorForMeasureWidth}`);
    // TODO check when this is > 2.0. See PR #1474

    const newMinimumStaffEntriesWidth: number = oldMinimumStaffEntriesWidth * elongationFactorForMeasureWidth;

    // Compute overflow of this measure's last lyric/chord into the next measure, per staff and per verse,
    // so the next measure's calculation can leave clearance for it.
    // overflow is measured against newMinimumStaffEntriesWidth (the bar position) using the same
    // pre-elongation xPosition convention used elsewhere in this calculator.
    for (const result of perStaffResults) {
      const lyricOverflows: number[] = this.computeContainerOverflows(result.lastLyricEntryDict, newMinimumStaffEntriesWidth);
      const chordOverflows: number[] = this.computeContainerOverflows(result.lastChordEntryDict, newMinimumStaffEntriesWidth);
      this.previousLyricOverflowsByStaff.set(result.staff, lyricOverflows);
      this.previousChordOverflowsByStaff.set(result.staff, chordOverflows);
    }
    // For staves that were skipped (invisible or empty) this measure, drop the previous overflow
    // so it doesn't get applied across a gap.
    for (const staff of Array.from(this.previousLyricOverflowsByStaff.keys())) {
      if (!visibleStaves.has(staff)) {
        this.previousLyricOverflowsByStaff.delete(staff);
      }
    }
    for (const staff of Array.from(this.previousChordOverflowsByStaff.keys())) {
      if (!visibleStaves.has(staff)) {
        this.previousChordOverflowsByStaff.delete(staff);
      }
    }

    return newMinimumStaffEntriesWidth;
  }

  private computeContainerOverflows(lastEntryDict: { [i: number]: any }, measureWidth: number): number[] {
    const overflows: number[] = [];
    for (const key of Object.keys(lastEntryDict)) {
      const i: number = Number(key);
      const entry: any = lastEntryDict[i];
      if (!entry) {
        continue;
      }
      // entry.xPosition is the lyric label's left edge in pre-elongation units.
      // entry.labelWidth is the label width (does not scale with elongation).
      // measureWidth is the elongated bar position.
      const rightEdge: number = entry.xPosition + entry.labelWidth;
      let overflow: number = Math.max(0, rightEdge - measureWidth);
      // If this lyric is a multi-syllable mid-word, the next syllable is connected by a dash.
      // The previous-measure elongation already reserved this.dashSpace for the dash via
      // overlapAllowedIntoNextMeasure -= dashSpace; the next measure's first lyric must clear
      // the dash too, otherwise the dash has no room to render between the two syllables.
      if (entry.needsDashSpaceAtEnd && this.dashSpace !== undefined) {
        overflow += this.dashSpace * entry.scale;
      }
      overflows[i] = overflow;
    }
    return overflows;
  }

  protected createGraphicalTie(tie: Tie, startGse: GraphicalStaffEntry, endGse: GraphicalStaffEntry,
                               startNote: GraphicalNote, endNote: GraphicalNote): GraphicalTie {
    return new GraphicalTie(tie, startNote, endNote);
  }


  protected updateStaffLineBorders(staffLine: StaffLine): void {
    staffLine.SkyBottomLineCalculator.updateStaffLineBorders();
    // Repetition instructions in their default position reserve no skyline space (see placeWordRepetitionInSkyline()),
    //   so that they don't increase the distance between systems. The top border includes them though:
    //   the first system of a page is placed below the title by its top border (VexFlowMusicSystem.calculateBorders()),
    //   and the composer and lyricist above it (calculatePageLabels()), so the composer was drawn over e.g. a "Fine"
    //   at the end of the first system.
    const shape: BoundingBox = staffLine.PositionAndShape;
    for (const box of this.placedWordRepetitionBoxes.get(staffLine) ?? []) {
      shape.BorderTop = Math.min(shape.BorderTop, box.top);
      shape.BorderMarginTop = Math.min(shape.BorderMarginTop, box.top);
    }
  }

  protected graphicalMeasureCreatedCalculations(measure: GraphicalMeasure): void {
    (measure as VexFlowMeasure).rules = this.rules;
    (measure as VexFlowMeasure).graphicalMeasureCreatedCalculations();
  }

  /**
   * Can be used to calculate articulations, stem directions, helper(ledger) lines, and overlapping note x-displacement.
   * Is Excecuted per voice entry of a staff entry.
   * After that layoutStaffEntry is called.
   * @param voiceEntry
   * @param graphicalNotes
   * @param graphicalStaffEntry
   * @param hasPitchedNote
   */
  protected layoutVoiceEntry(voiceEntry: VoiceEntry, graphicalNotes: GraphicalNote[], graphicalStaffEntry: GraphicalStaffEntry,
                             hasPitchedNote: boolean): void {
      for (let i: number = 0; i < graphicalNotes.length; i++) {
        graphicalNotes[i] = this.stafflineNoteCalculator.positionNote(graphicalNotes[i]);
      }
  }

  /**
   * Do all layout calculations that have to be done per staff entry, like dots, ornaments, arpeggios....
   * This method is called after the voice entries are handled by layoutVoiceEntry().
   * @param graphicalStaffEntry
   */
  protected layoutStaffEntry(graphicalStaffEntry: GraphicalStaffEntry): void {
    (graphicalStaffEntry.parentMeasure as VexFlowMeasure).layoutStaffEntry(graphicalStaffEntry);
  }

  /**
   * Is called at the begin of the method for creating the vertically aligned staff measures belonging to one source measure.
   */
  protected initGraphicalMeasuresCreation(): void {
    return;
  }

  /**
   * add here all given articulations to the VexFlowGraphicalStaffEntry and prepare them for rendering.
   * @param articulations
   * @param voiceEntry
   * @param graphicalStaffEntry
   */
  protected layoutArticulationMarks(articulations: Articulation[], voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry): void {
    // uncomment this when implementing:
    // let vfse: VexFlowStaffEntry = (graphicalStaffEntry as VexFlowStaffEntry);

    return;
  }

  /**
   * Calculate the shape (Bezier curve) for this tie.
   * @param tie
   * @param tieIsAtSystemBreak
   * @param isTab Whether this tie is for a tab note (guitar tabulature)
   */
  protected layoutGraphicalTie(tie: GraphicalTie, tieIsAtSystemBreak: boolean, isTab: boolean): void {
    const startNote: VexFlowGraphicalNote = (tie.StartNote as VexFlowGraphicalNote);
    const endNote: VexFlowGraphicalNote = (tie.EndNote as VexFlowGraphicalNote);

    let vfStartNote: VF.StemmableNote  = undefined;
    let startNoteIndexInTie: number = 0;
    if (startNote && startNote.vfnote && startNote.vfnote.length >= 2) {
      vfStartNote = startNote.vfnote[0];
      startNoteIndexInTie = startNote.vfnote[1];
    }

    let vfEndNote: VF.StemmableNote  = undefined;
    let endNoteIndexInTie: number = 0;
    if (endNote && endNote.vfnote && endNote.vfnote.length >= 2) {
      vfEndNote = endNote.vfnote[0];
      endNoteIndexInTie = endNote.vfnote[1];
    }
    // Standard staves use the layout direction; TAB sustains below use only explicit source placement.
    const tieDirection: PlacementEnum = tie.Tie.getTieDirection(startNote?.sourceNote);

    if (tieIsAtSystemBreak) {
      // split tie into two ties.
      // In a TAB staff, TabTies like in one system (see below), but only the part in the first system gets the label
      //   of a hammer-on or pull-off ("H" or "P"), like in MuseScore: it isn't repeated in the next system.
      //   (notes: any, because the typings of TabTie want both notes, though a TabTie draws a part with one, like a StaveTie)
      if (vfStartNote) { // first_note or last_note must be not null in Vexflow
        const notes: any = {
          first_indices: [startNoteIndexInTie],
          first_note: vfStartNote
        };
        const vfTie1: VF.StaveTie = isTab ? this.createTabTie(notes, tie, tie.Tie.Type) : this.createStaveTie(notes, tieDirection);
        VexFlowConverter.setVexFlowTextFontFamily((vfTie1 as any).font, this.rules); // e.g. "H" for a hammer-on
        const measure1: VexFlowMeasure = (startNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure);
        measure1.addStaveTie(vfTie1, tie);
      }

      if (vfEndNote) {
        const notes: any = {
          last_indices: [endNoteIndexInTie],
          last_note: vfEndNote
        };
        const vfTie2: VF.StaveTie = isTab ? this.createTabTie(notes, tie) : this.createStaveTie(notes, tieDirection);
        const measure2: VexFlowMeasure = (endNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure);
        measure2.addStaveTie(vfTie2, tie);
      }
    } else {
      // normal case
      if (vfStartNote || vfEndNote) { // one of these must be not null in Vexflow
        let vfTie: any;
        if (isTab) {
          if (tie.Tie.Type === "S") {
            //calculate direction
            const startTieNote: TabNote = <TabNote> tie.StartNote.sourceNote;
            const endTieNote: TabNote = <TabNote> tie.EndNote.sourceNote;
            let slideDirection: number = 1;
            if (startTieNote.DisplayedFretNumber > endTieNote.DisplayedFretNumber) {
              slideDirection = -1;
            }
            vfTie = new VF.TabSlide(
              {
                first_indices: [startNoteIndexInTie],
                first_note: vfStartNote,
                last_indices: [endNoteIndexInTie],
                last_note: vfEndNote,
              },
              slideDirection
            );
          } else {
            vfTie = this.createTabTie(
              {
                first_indices: [startNoteIndexInTie],
                first_note: vfStartNote,
                last_indices: [endNoteIndexInTie],
                last_note: vfEndNote,
              },
              tie, tie.Tie.Type
            );
          }
          VexFlowConverter.setVexFlowTextFontFamily(vfTie.font, this.rules); // e.g. "H" for a hammer-on

        } else { // not Tab (guitar), normal StaveTie
          vfTie = this.createStaveTie({
            first_indices: [startNoteIndexInTie],
            first_note: vfStartNote,
            last_indices: [endNoteIndexInTie],
            last_note: vfEndNote
          }, tieDirection);
        }

        const measure: VexFlowMeasure = (endNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure);
        measure.addStaveTie(vfTie, tie);
      }
    }
  }

  /**
   * Creates a Vexflow tie in a TAB staff. It curves upwards, unless a sustain tie has a direction in the XML.
   * Not the direction of tie.Tie.getTieDirection(): that can be one chosen by the layout for a standard staff.
   * @param notes The notes of the tie (or of the part of a tie across a system break), see VF.TabTie.
   * @param tie The tie.
   * @param label The label, e.g. "H" for a hammer-on.
   * @returns The Vexflow tie.
   */
  private createTabTie(notes: any, tie: GraphicalTie, label?: string): VF.TabTie {
    const vfTie: VF.TabTie = new VF.TabTie(notes, label);
    if (tie.Tie.Type === TieTypes.SIMPLE) {
      this.setVexFlowTieDirection(vfTie, tie.Tie.getTieDirectionFromXml(tie.StartNote?.sourceNote));
    }
    return vfTie;
  }

  /** Sets the direction of a Vexflow tie, if one is given. */
  private setVexFlowTieDirection(vfTie: VF.StaveTie, direction: PlacementEnum): void {
    if (direction === PlacementEnum.Below) {
      (vfTie as any).setDirection(1); // + is down in vexflow
    } else if (direction === PlacementEnum.Above) {
      (vfTie as any).setDirection(-1);
    }
  }

  /**
   * Creates a Vexflow tie in a standard staff, curved in the given direction.
   * @param notes The notes of the tie (or of the part of a tie across a system break), see VF.StaveTie.
   * @param direction The direction, e.g. from the XML. Without one, Vexflow takes it from the stem direction of the notes.
   * @returns The Vexflow tie.
   */
  private createStaveTie(notes: any, direction: PlacementEnum): VF.StaveTie {
    const vfTie: VF.StaveTie = new VF.StaveTie(notes);
    this.setVexFlowTieDirection(vfTie, direction);
    // the patched StaveTie.renderTie() scales the curve
    const staffScale: number = (notes.first_note ?? notes.last_note)?.getStaffScale() ?? 1;
    if (staffScale !== 1) {
        VexFlowStaffScale.scaleRenderOptions((vfTie as any).render_options, ["y_shift", "tie_spacing"], staffScale);
    }
    return vfTie;
  }

  /**
   * Lays out a tie into a note that ends a tie without a start note: from the start of the measure,
   * like the part of a tie continued in the next system (see layoutGraphicalTie()).
   * @param endNote The note the tie ends at.
   */
  protected layoutTieWithoutStartNote(endNote: GraphicalNote): void {
    const vfEndNote: VF.StemmableNote = (endNote as VexFlowGraphicalNote).vfnote?.[0];
    if (!vfEndNote) {
      return;
    }
    const vfTie: VF.StaveTie = this.createStaveTie(
      {
        last_indices: [(endNote as VexFlowGraphicalNote).vfnote[1]],
        last_note: vfEndNote
      },
      endNote.sourceNote.TieStopWithoutStartDirection
    );
    (endNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure).vfTies.push(vfTie);
  }

  protected calculateDynamicExpressionsForMultiExpression(multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
    if (measureIndex < this.rules.MinMeasureToDrawIndex || measureIndex > this.rules.MaxMeasureToDrawIndex) {
      return;
      // we do already use the min/max in MusicSheetCalculator.calculateDynamicsExpressions,
      // but this may be necessary for StaffLinkedExpressions, not tested.
    }
    // calculate absolute Timestamp
    const absoluteTimestamp: Fraction = multiExpression.AbsoluteTimestamp;
    const measures: GraphicalMeasure[] = this.graphicalMusicSheet.MeasureList[measureIndex];
    const staffLine: StaffLine = measures[staffIndex].ParentStaffLine;
    const startMeasure: GraphicalMeasure = measures[staffIndex];

    // start position in staffline:
    // const useStaffEntryBorderLeft: boolean = multiExpression.StartingContinuousDynamic?.DynamicType === ContDynamicEnum.diminuendo;
    const continuousDynamic: ContinuousDynamicExpression = multiExpression.StartingContinuousDynamic;
    const useStaffEntryBorderLeft: boolean = continuousDynamic !== undefined && !continuousDynamic.IsStartOfSoftAccent;
    const dynamicStartPosition: PointF2D = this.getRelativePositionInStaffLineFromTimestamp(
      absoluteTimestamp,
      staffIndex,
      staffLine,
      staffLine?.isPartOfMultiStaffInstrument(),
      undefined,
      useStaffEntryBorderLeft
      );
    if (dynamicStartPosition.x <= 0) {
      dynamicStartPosition.x = startMeasure.beginInstructionsWidth + this.rules.RhythmRightMargin;
    }

    if (multiExpression.InstantaneousDynamic) {
      const graphicalInstantaneousDynamic: VexFlowInstantaneousDynamicExpression = new VexFlowInstantaneousDynamicExpression(
        multiExpression.InstantaneousDynamic,
        staffLine,
        startMeasure);
      // compare with multiExpression.InstantaneousDynamic.InMeasureTimestamp or add a relative timestamp? if we ever need a separate timestamp
      this.calculateGraphicalInstantaneousDynamicExpression(graphicalInstantaneousDynamic, dynamicStartPosition, absoluteTimestamp);
      this.dynamicExpressionMap.set(absoluteTimestamp.RealValue, graphicalInstantaneousDynamic.PositionAndShape);
    }
    if (continuousDynamic) {
      const graphicalContinuousDynamic: VexFlowContinuousDynamicExpression = new VexFlowContinuousDynamicExpression(
        continuousDynamic,
        staffLine,
        startMeasure.parentSourceMeasure);
      graphicalContinuousDynamic.StartMeasure = startMeasure;
      graphicalContinuousDynamic.IsSoftAccent = multiExpression.StartingContinuousDynamic.IsStartOfSoftAccent;
      //graphicalContinuousDynamic.StartIsEnd = multiExpression.StartingContinuousDynamic.EndMultiExpression === multiExpression;

      if (!graphicalContinuousDynamic.IsVerbal && continuousDynamic.EndMultiExpression) {
        try {
        this.calculateGraphicalContinuousDynamic(graphicalContinuousDynamic, dynamicStartPosition);
        graphicalContinuousDynamic.updateSkyBottomLine();
        } catch (e) {
          // a wedge whose calculation fails isn't drawn, instead of failing the whole render
          //   (see calculateGraphicalContinuousDynamic(), also in MusicSheetCalculator)
        }
      } else if (graphicalContinuousDynamic.IsVerbal) {
        this.calculateGraphicalVerbalContinuousDynamic(graphicalContinuousDynamic, dynamicStartPosition);
      } else {
        log.warn("This continuous dynamic is not covered. measure" + multiExpression.SourceMeasureParent.MeasureNumber);
      }
    }
  }

  /**
   * Calculates a wedge that starts before the drawing range (EngravingRules.MinMeasureToDrawIndex, e.g. drawFromMeasureNumber) and
   * ends in it or after it: from the start of the first measure drawn on, like after a system break (see
   * MusicSheetCalculator.calculateGraphicalContinuousDynamic()). The dynamic at its start isn't drawn.
   * @param wedge the wedge (not a verbal one like "cresc.")
   * @param firstMeasureIndex the index of the first measure drawn
   * @param staffIndex the index of the wedge's staff
   */
  protected calculateWedgeStartingBeforeDrawingRange(wedge: ContinuousDynamicExpression, firstMeasureIndex: number, staffIndex: number): void {
    const startMeasure: GraphicalMeasure = this.graphicalMusicSheet.MeasureList[firstMeasureIndex][staffIndex];
    const staffLine: StaffLine = startMeasure.ParentStaffLine;
    if (!staffLine) {
      return;
    }
    const graphicalContinuousDynamic: VexFlowContinuousDynamicExpression = new VexFlowContinuousDynamicExpression(
      wedge,
      staffLine,
      startMeasure.parentSourceMeasure);
    graphicalContinuousDynamic.StartMeasure = startMeasure;
    graphicalContinuousDynamic.IsSoftAccent = wedge.IsStartOfSoftAccent;
    try {
      // (the start position isn't used: a cut-off start begins where the part of a wedge after a system break does)
      this.calculateGraphicalContinuousDynamic(graphicalContinuousDynamic, new PointF2D(0, 0));
      graphicalContinuousDynamic.updateSkyBottomLine();
    } catch (e) {
      // a wedge whose calculation fails isn't drawn, instead of failing the whole render, see calculateDynamicExpressionsForMultiExpression()
    }
  }

  protected createMetronomeMark(metronomeExpression: InstantaneousTempoExpression): void {
    // Draw the mark on the first visible staff of its measure, where all tempo markings go
    //   (MusicSheetCalculator.calculateTempoExpressionsForMultiTempoExpression). The expression's StaffNumber is the
    //   staff within its part, not an index into the measure list: used as one, it put every part's mark on the
    //   first staff of the score, and lost the mark when that staff was hidden.
    const sourceMeasures: SourceMeasure[] = this.graphicalMusicSheet.ParentMusicSheet.SourceMeasures;
    const absoluteTimestamp: Fraction = metronomeExpression.ParentMultiTempoExpression.AbsoluteTimestamp;
    let measureIndex: number = metronomeExpression.ParentMultiTempoExpression.SourceMeasureParent.measureListIndex;
    while (measureIndex + 1 < sourceMeasures.length && absoluteTimestamp.gte(sourceMeasures[measureIndex + 1].AbsoluteTimestamp)) {
      measureIndex++;
    }
    while (measureIndex > 0 && absoluteTimestamp.lt(sourceMeasures[measureIndex].AbsoluteTimestamp)) {
      measureIndex--;
    }
    if (measureIndex < this.rules.MinMeasureToDrawIndex || measureIndex > this.rules.MaxMeasureToDrawIndex) {
      return;
    }
    const vfMeasure: VexFlowMeasure = this.graphicalMusicSheet.MeasureList[measureIndex]?.find(
      (measure: GraphicalMeasure) => measure?.ParentStaffLine && measure.ParentStaff.isVisible()) as VexFlowMeasure;
    if (!vfMeasure) {
      return;
    }
    const firstMetronomeMark: boolean = measureIndex === 0;
    // A measure can have marks at different times. The same mark at the same time, typically repeated in another
    //   part, is drawn once, following the tempo-text deduplication rule above.
    const timestamp: Fraction = Fraction.minus(absoluteTimestamp, sourceMeasures[measureIndex].AbsoluteTimestamp);
    if (this.metronomePlacements.some((placement: IMetronomePlacement): boolean => placement.measure === vfMeasure &&
      placement.expression.ParentMultiTempoExpression.AbsoluteTimestamp.Equals(absoluteTimestamp) &&
      this.isSameMetronomeMark(placement.expression, metronomeExpression))) {
      return;
    }
    const vfStave: VF.Stave = vfMeasure.getVFStave();

    let yShift: number = this.rules.MetronomeMarkYShift;
    let hasExpressionsAboveStaffline: boolean = false;
    for (const expression of metronomeExpression.parentMeasure.TempoExpressions) {
      const isMetronomeExpression: boolean = expression.InstantaneousTempo?.TempoType === TempoType.metronomeMark;
      // Only tempo text at the time of the mark lies under it, so text elsewhere in the measure does not raise it.
      //   A tempo given only by <sound tempo> has no text.
      if (expression.EntriesList.length > 0 && expression.getPlacementOfFirstEntry() === PlacementEnum.Above &&
          !isMetronomeExpression && expression.AbsoluteTimestamp.Equals(absoluteTimestamp)) {
        hasExpressionsAboveStaffline = true;
        break;
      }
    }
    if (hasExpressionsAboveStaffline) {
      yShift -= 1.4;
    }
    const skyline: number[] = vfMeasure.ParentStaffLine.SkyLine;

    if (metronomeExpression.metronomeNoteGroupLeft && metronomeExpression.metronomeNoteGroupRight) {
      // Complex metronome mark (note equation, e.g. swing notation)
      const noteEquation: any = this.buildNoteEquationForVexFlow(
        metronomeExpression.metronomeNoteGroupLeft,
        metronomeExpression.metronomeNoteGroupRight
      );
      (vfStave as any).setTempo({ noteEquation }, yShift * unitInPixels);
    } else {
      // Simple metronome mark: note = BPM
      let vexflowDuration: string = "q";
      if (metronomeExpression.beatUnit) {
        const duration: Fraction = NoteTypeHandler.getNoteDurationFromType(metronomeExpression.beatUnit);
        vexflowDuration = VexFlowConverter.durations(duration, false)[0];
      }
      vfStave.setTempo(
        {
            bpm: metronomeExpression.TempoInBpm,
            dots: metronomeExpression.dotCount as any, // VexFlow accepts a count; the Stave typings declare a boolean.
            duration: vexflowDuration
        },
        yShift * unitInPixels);
    }

    const index: number = vfStave.getModifiers().length - 1;
    const mark: VF.StaveTempo = vfStave.getModifiers()[index] as VF.StaveTempo;
    VexFlowConverter.setVexFlowTextFontFamily((mark as any).font, this.rules);
    let xShift: number = firstMetronomeMark ? this.rules.MetronomeMarkXShift * unitInPixels : 0;
    if (timestamp.RealValue > 0) {
      // Within the measure, place the mark at its time, like other expressions.
      const staffLine: StaffLine = vfMeasure.ParentStaffLine;
      const position: PointF2D = this.getRelativePositionInStaffLineFromTimestamp(
        metronomeExpression.ParentMultiTempoExpression.AbsoluteTimestamp,
        this.graphicalMusicSheet.MeasureList[measureIndex].indexOf(vfMeasure),
        staffLine,
        staffLine.isPartOfMultiStaffInstrument()
      );
      // StaveTempo.draw adds the beginning modifiers' width to every tempo mark.
      xShift = (position.x - vfMeasure.PositionAndShape.RelativePosition.x) * unitInPixels - vfStave.getModifierXShift(index);
    }
    mark.setShiftX(xShift);
    // Measure first, so that the existing reservation below is not treated as notation under this mark.
    this.prepareMetronomePlacement(vfMeasure, metronomeExpression, mark, index, xShift, yShift);
    vfMeasure.hasMetronomeMark = true;
    if (skyline && timestamp.RealValue <= 0) {
      // Retain the established space above a mark at the beginning of a measure.
      skyline[0] = Math.min(skyline[0], -4.5 + yShift);
    }
  }

  /** Measures the drawn mark and its clearance from the notation, before tempo text takes its space. */
  private prepareMetronomePlacement(measure: VexFlowMeasure, expression: InstantaneousTempoExpression, mark: VF.StaveTempo,
                                    index: number, xShift: number, yShift: number): void {
    const stave: VF.Stave = measure.getVFStave();
    const staffLine: StaffLine = measure.ParentStaffLine;
    const staffLineWidth: number = staffLine.PositionAndShape.Size.width;
    // Draw into a geometric context one staffline wider on each side, so that no part of the mark is clipped.
    const margin: number = staffLineWidth * unitInPixels;
    const context: GeometricSkyBottomLineContext =
      new GeometricSkyBottomLineContext(3 * margin, 300, this.rules.GeometricSkyBottomLineCaches);
    context.translate(margin + measure.PositionAndShape.RelativePosition.x * unitInPixels - stave.getX(), -stave.getYForLine(0));
    const previousContext: Vex.IRenderContext = stave.getContext();
    try {
      stave.setContext(context as any);
      mark.draw(stave, stave.getModifierXShift(index));
    } finally {
      stave.setContext(previousContext);
    }
    const columnTops: number[] = [];
    const columnBottoms: number[] = [];
    context.copyExtentsInto(columnTops, columnBottoms);
    const bounds: IMetronomeBounds = {left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity};
    columnTops.forEach((top: number, column: number): void => {
      bounds.left = Math.min(bounds.left, column - margin);
      bounds.right = Math.max(bounds.right, column + 1 - margin);
      bounds.top = Math.min(bounds.top, top);
      bounds.bottom = Math.max(bounds.bottom, columnBottoms[column]);
    });
    if (bounds.left > bounds.right) {
      return;
    }
    const atMeasureStart: boolean = expression.ParentMultiTempoExpression.AbsoluteTimestamp.lte(measure.parentSourceMeasure.AbsoluteTimestamp);
    if (!atMeasureStart) {
      // Keep a mark placed within the measure inside its staffline, like calculateLabel() does for text.
      let horizontalOffset: number = 0;
      if (bounds.right / unitInPixels > staffLineWidth) {
        horizontalOffset = staffLineWidth - this.rules.MeasureRightMargin - bounds.right / unitInPixels;
      }
      const left: number = bounds.left / unitInPixels + horizontalOffset;
      if (left < staffLine.PositionAndShape.BorderMarginLeft) {
        horizontalOffset += staffLine.PositionAndShape.BorderMarginLeft - left + this.rules.LabelXOffsetForStafflineLeftOverflowCheck;
      }
      mark.setShiftX(xShift + horizontalOffset * unitInPixels);
      bounds.left += horizontalOffset * unitInPixels;
      bounds.right += horizontalOffset * unitInPixels;
    }
    // Keep the existing position unless the drawing intersects the notation; then keep TempoYSpacing from it.
    const clearance: number = staffLine.SkyBottomLineCalculator.getSkyLineMinInRange(
      bounds.left / unitInPixels, bounds.right / unitInPixels) - bounds.bottom / unitInPixels;
    const offset: number = clearance < 0 ? clearance - this.rules.TempoYSpacing : 0;
    bounds.top += offset * unitInPixels;
    bounds.bottom += offset * unitInPixels;
    this.metronomePlacements.push({measure, expression, mark, bounds, yShift: (yShift + offset) * unitInPixels});
  }

  protected layoutMetronomeMarks(): void {
    const occupiedByStaffLine: Map<StaffLine, IMetronomeBounds[]> = new Map<StaffLine, IMetronomeBounds[]>();
    const padding: number = this.rules.TempoYSpacing * unitInPixels;
    for (const placement of this.metronomePlacements) {
      const staffLine: StaffLine = placement.measure.ParentStaffLine;
      let occupied: IMetronomeBounds[] = occupiedByStaffLine.get(staffLine);
      if (!occupied) {
        occupied = [];
        for (const expression of staffLine.AbstractExpressions) {
          if (!(expression instanceof GraphicalInstantaneousTempoExpression) || !expression.GraphicalLabel.Label.text) {
            continue;
          }
          // The label's border without its margin, so that a mark fitting beside the text is not stacked.
          const box: BoundingBox = expression.GraphicalLabel.PositionAndShape;
          occupied.push({
            left: (box.RelativePosition.x + box.BorderLeft) * unitInPixels,
            right: (box.RelativePosition.x + box.BorderRight) * unitInPixels,
            top: (box.RelativePosition.y + box.BorderTop) * unitInPixels,
            bottom: (box.RelativePosition.y + box.BorderBottom) * unitInPixels
          });
        }
        occupied.sort((a: IMetronomeBounds, b: IMetronomeBounds): number => b.bottom - a.bottom);
        occupiedByStaffLine.set(staffLine, occupied);
      }
      const bounds: IMetronomeBounds = placement.bounds;
      let offset: number = 0;
      // Moving only upwards allows one bottom-to-top pass, including earlier marks.
      // Only an actual overlap moves the mark; the padding applies to the resolved position.
      for (const obstacle of occupied) {
        if (bounds.left < obstacle.right && bounds.right > obstacle.left &&
            bounds.bottom + offset > obstacle.top && bounds.top + offset < obstacle.bottom) {
          offset = obstacle.top - padding - bounds.bottom;
        }
      }
      placement.mark.setShiftY(placement.yShift + offset);
      bounds.top += offset;
      bounds.bottom += offset;
      // Keep bottom-to-top order without sorting the whole list again; retain order for equal bottoms.
      let insertionIndex: number = 0;
      while (insertionIndex < occupied.length && occupied[insertionIndex].bottom >= bounds.bottom) {
        insertionIndex++;
      }
      occupied.splice(insertionIndex, 0, bounds);
      // Reserve the drawing, so that what is placed after it stays clear of it, e.g. a rehearsal mark at the same
      //   measure start (calculateRehearsalMark()), which was drawn over the mark's number.
      staffLine.SkyBottomLineCalculator.updateSkyLineInRange(
        bounds.left / unitInPixels, bounds.right / unitInPixels, bounds.top / unitInPixels);
    }
  }

  /** Convert MetronomeNoteGroup data into the format expected by VexFlow's StaveTempo.drawNoteEquation(). */
  private buildNoteEquationForVexFlow(left: MetronomeNoteGroup, right: MetronomeNoteGroup): any {
    const convertGroup: (group: MetronomeNoteGroup) => any = (group) => {
      const notes: any[] = group.notes.map(note => {
        const duration: Fraction = NoteTypeHandler.getNoteDurationFromType(note.type);
        const vfDuration: string = VexFlowConverter.durations(duration, false)[0];
        return {
          duration: vfDuration,
          dots: note.dots,
          beam: note.beam,
          tied: note.tied,
        };
      });
      const result: any = { notes };
      if (group.tuplet) {
        result.tuplet = {
          actualNotes: group.tuplet.actualNotes,
          normalNotes: group.tuplet.normalNotes,
          bracket: group.tuplet.bracket,
          showNumber: group.tuplet.showNumber,
        };
      }
      return result;
    };
    return {
      left: convertGroup(left),
      right: convertGroup(right),
    };
  }

  protected calculateRehearsalMark(measure: SourceMeasure): void {
    const rehearsalExpression: RehearsalExpression = measure.rehearsalExpression;
    if (!rehearsalExpression) {
      return;
    }
    // MeasureList is indexed like SourceMeasures. Not by the measure number: it can repeat, e.g. it starts again at 1
    //   after a final barline with EngravingRules.NewPartAndSystemAfterFinalBarline, which drew the marks after it in the first part.
    // const staffNumber: number = 0;
    for (const gMeasure of this.graphicalMusicSheet.MeasureList[measure.measureListIndex]) {
      const vfStave: VF.Stave = (gMeasure as VexFlowMeasure)?.getVFStave();
      if (!vfStave || !gMeasure.isVisible()) { // potentially multi measure rest
        continue;
      }
      let yOffset: number = -this.rules.RehearsalMarkYOffsetDefault - this.rules.RehearsalMarkYOffset;
      if (gMeasure.parentSourceMeasure.isReducedToMultiRest) {
        // we could add other conditions here where we want more offset to avoid collisions
        yOffset += this.rules.RehearsalMarkYOffsetAddedForRehearsalMarks;
      }
      let xOffset: number = this.rules.RehearsalMarkXOffsetDefault + this.rules.RehearsalMarkXOffset;
      if (measure.IsSystemStartMeasure) {
        xOffset += this.rules.RehearsalMarkXOffsetSystemStartMeasure;
      }
      // const section: VF.StaveSection = new VF.StaveSection(rehearsalExpression.label, vfStave.getX(), yOffset);
      // (vfStave as any).modifiers.push(section);
      const fontSize: number = this.rules.RehearsalMarkFontSize;

      // Lift the rehearsal mark above whatever rises above the staff under it (high notes, an Above chord
      //   symbol, ...) so it doesn't overlap them, and reserve skyline space for the lifted mark (otherwise
      //   it can collide with the system above). The mark is a fixed-offset VexFlow StaveSection that isn't
      //   part of the skyline, so without this it can sit right on top of tall notes -- which happens in
      //   normal rendering (e.g. high drum-stave notes) and in lazy/incremental rendering (the mark's measure can be
      //   drawn at a slightly different x, over taller notes, than a normal render). Only the Above chord
      //   symbol was previously considered here; now the notes under the mark are too.
      let minBottomY: number; // undefined -> no clamping in StaveSection.draw (VexFlowPatch)
      const staffLine: StaffLine = gMeasure.ParentStaffLine;
      if (staffLine) {
        // x-footprint of the rehearsal mark box (absolute units, as the skyline is indexed): VexFlow draws it after the
        //   clef, key and time signature (Stave.getModifierXShift()), xOffset further, at least 18 px wide (StaveSection.draw()).
        //   xOffset/fontSize are in px; the label width is a conservative estimate.
        let start: number = gMeasure.PositionAndShape.AbsolutePosition.x + (vfStave.getModifierXShift(0) + xOffset) / unitInPixels;
        let end: number = start + Math.max(18, rehearsalExpression.label.length * fontSize * 0.6 + fontSize) / unitInPixels;
        // also clear an Above chord symbol in the measure: it is placed (calculateChordSymbols, earlier)
        //   against the skyline and can sit right where the mark goes, possibly beyond the mark's footprint.
        const chord: GraphicalChordSymbolContainer = this.rules.RehearsalMarkAboveChordSymbol
          ? this.getFirstChordSymbolAbove(gMeasure) : undefined;
        if (chord) {
          const containerPsh: BoundingBox = chord.PositionAndShape;
          const xInUnits: number = containerPsh.Parent.AbsolutePosition.x + containerPsh.RelativePosition.x;
          start = Math.min(start, containerPsh.BorderMarginLeft + xInUnits);
          end = Math.max(end, containerPsh.BorderMarginRight + xInUnits);
        }
        // highest element above the staff line under the mark (negative = above it), read from the skyline
        //   (final by now: updated by calculateSkyBottomLines + calculateChordSymbols, both earlier).
        const topRelative: number = staffLine.SkyBottomLineCalculator.getSkyLineMinInRange(start, end);
        if (topRelative < 0) { // only lift if something actually rises above the staff here
          const marginInUnits: number = 0.5; // small gap between mark bottom and what's below it
          // StaveSection.draw (VexFlowPatch) shifts the mark up so its box bottom doesn't exceed
          //   stave.getYForLine(0) + minBottomY (px), keeping the mark above that element:
          minBottomY = (topRelative - marginInUnits) * unitInPixels;
          // reserve skyline over the range so updateStaffLineBorders/calculateSystemYLayout make room for the lifted mark
          const markHeightInUnits: number = fontSize / unitInPixels * 1.6 + marginInUnits; // conservative StaveSection box height
          staffLine.SkyBottomLineCalculator.updateSkyLineInRange(start, end, topRelative - markHeightInUnits);
        }
      }

      // fontSize and minBottomY are extra arguments from VexFlowPatch (stave.js / stavesection.js)
      (vfStave as any).setSection(rehearsalExpression.label, yOffset, xOffset, fontSize, minBottomY);
      const section: VF.StaveModifier = CollectionUtil.getLastElement(vfStave.getModifiers());
      VexFlowConverter.setVexFlowTextFontFamily((section as any).font, this.rules);
      return; // only draw one rehearsal mark at top (visible) instrument
    }
  }

  /** Returns the leftmost (smallest x) Above-placed chord symbol container in the measure, or undefined if there is none.
   *  The rehearsal mark sits at the measure start, so this is the chord it can collide with (see calculateRehearsalMark). */
  private getFirstChordSymbolAbove(gMeasure: GraphicalMeasure): GraphicalChordSymbolContainer {
    let first: GraphicalChordSymbolContainer = undefined;
    let firstX: number = Number.MAX_VALUE;
    for (const staffEntry of gMeasure.staffEntries) {
      for (const chordContainer of staffEntry.graphicalChordContainers ?? []) {
        if (chordContainer.GetChordSymbolContainer.Placement !== PlacementEnum.Above) {
          continue;
        }
        const x: number = chordContainer.PositionAndShape.AbsolutePosition.x; // x layout is final here, unlike y
        if (x < firstX) {
          firstX = x;
          first = chordContainer;
        }
      }
    }
    return first;
  }

  /**
   * Calculate a single OctaveShift for a [[MultiExpression]].
   * @param sourceMeasure
   * @param multiExpression
   * @param measureIndex
   * @param staffIndex
   */
  protected calculateSingleOctaveShift(sourceMeasure: SourceMeasure, multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
    // calculate absolute Timestamp and startStaffLine (and EndStaffLine if needed)
    const octaveShift: OctaveShift = multiExpression.OctaveShiftStart;

    const startTimeStamp: Fraction = octaveShift.ParentStartMultiExpression.Timestamp;
    const endTimeStamp: Fraction = octaveShift.ParentEndMultiExpression?.Timestamp;

    const minMeasureToDrawIndex: number = this.rules.MinMeasureToDrawIndex;
    const maxMeasureToDrawIndex: number = this.rules.MaxMeasureToDrawIndex;

    let startStaffLine: StaffLine = this.graphicalMusicSheet.MeasureList[measureIndex][staffIndex].ParentStaffLine;
    if (!startStaffLine) { // fix for rendering range set. all of these can probably be done cleaner.
      startStaffLine = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex].ParentStaffLine;
    }

    let endMeasure: GraphicalMeasure = undefined;
    if (octaveShift.ParentEndMultiExpression) {
      endMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(octaveShift.ParentEndMultiExpression.SourceMeasureParent,
                                                                                         staffIndex);
    } else {
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true); // get last rendered measure
    }
    // the indices, not the measure number: with a pickup measure, that is the index, so a line starting in the first measure
    //   drawn was cut off and one ending right after the last measure drawn wasn't drawn; and it can repeat, see calculateRehearsalMark()
    const endIsClipped: boolean = endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex;
    if (endIsClipped) { // octaveshift ends in measure not rendered
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true);
    }
    let startMeasure: GraphicalMeasure = undefined;
    if (octaveShift.ParentStartMultiExpression) {
      startMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(octaveShift.ParentStartMultiExpression.SourceMeasureParent,
                                                                                           staffIndex);
    } else {
      startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
    }
    const startIsClipped: boolean = startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex;
    if (startIsClipped) { // octaveshift starts before range of measures selected to render
      startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
      startStaffLine = startMeasure.ParentStaffLine;
    }

    if (startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        startMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex) {
      // completely out of drawing range, don't draw anything
      return;
    }

    let endStaffLine: StaffLine = endMeasure.ParentStaffLine;
    if (!endStaffLine) {
      endStaffLine = startStaffLine;
    }

    if (endMeasure && startStaffLine && endStaffLine) {
      // calculate GraphicalOctaveShift and RelativePositions
      const startNoteMeasures: GraphicalMeasure[] = startIsClipped ? startStaffLine.Measures : [startMeasure];
      const endNoteMeasures: GraphicalMeasure[] = endIsClipped ? endStaffLine.Measures : [endMeasure];
      const graphicalOctaveShift: VexFlowOctaveShift = new VexFlowOctaveShift(octaveShift, startStaffLine.PositionAndShape);
      graphicalOctaveShift.staffScale = startStaffLine.Scale;
      // A clipped start or end lies in a measure that isn't drawn: use the first or last note of the drawn range
      //   (startNoteMeasures, endNoteMeasures), not the note at its timestamp in the first or last drawn measure.
      let startStaffEntry: GraphicalStaffEntry = startIsClipped ? undefined : startMeasure.findGraphicalStaffEntryFromTimestamp(startTimeStamp);
      if (!this.hasVexFlowNote(startStaffEntry) && !startIsClipped) {
        // No note of its staff at its time, e.g. where its voice continues on the other staff of a piano:
        //   the staves of a system share the x of a time, so borrow the horizontal anchor of another staff's note there,
        //   while keeping the bracket on its source staff.
        for (const measure of this.graphicalMusicSheet.MeasureList[measureIndex]) {
          if (measure.ParentStaffLine?.ParentMusicSystem !== startStaffLine.ParentMusicSystem) {
            continue; // not drawn, e.g. a hidden part
          }
          const entry: GraphicalStaffEntry = measure.findGraphicalStaffEntryFromTimestamp(startTimeStamp);
          if (this.hasVexFlowNote(entry)) {
            startStaffEntry = entry;
            graphicalOctaveShift.startStave = (startMeasure as VexFlowMeasure).getVFStave();
            break;
          }
        }
      }
      if (!this.hasVexFlowNote(startStaffEntry)) {
        startStaffEntry = this.findBoundaryNoteEntry(startNoteMeasures);
      }
      if (!startStaffEntry || !graphicalOctaveShift.setStartNote(startStaffEntry)) {
        return;
      }
      if (!graphicalOctaveShift.endNote) { // fix for rendering range set
        const endGse: GraphicalStaffEntry = this.findBoundaryNoteEntry(endNoteMeasures, true);
        if (!endGse) {
          // shouldn't happen, but apparently some MusicXMLs (GuitarPro/Sibelius) have measures without StaffEntries.
          graphicalOctaveShift.graphicalEndAtMeasureEnd = true;
          return;
        }
        graphicalOctaveShift.setEndNote(endGse);
        if (!graphicalOctaveShift.endNote) {
          return;
        }
      }
      // calculate RelativePosition and Dashes
      let endStaffEntry: GraphicalStaffEntry = endIsClipped ? undefined : endMeasure.findGraphicalStaffEntryFromTimestamp(endTimeStamp);
      if (!this.hasVexFlowNote(endStaffEntry) && endTimeStamp && !endIsClipped) {
        // endTimeStamp can be undefined for an unterminated octave-shift (start without stop,
        //   e.g. from OMR-generated MusicXML), see #1439 / #1376 for similar cases.
        // No exact match (e.g. pending stop with computed inclusive end).
        // Find the latest staff entry at or before the end timestamp.
        for (let i: number = endMeasure.staffEntries.length - 1; i >= 0; i--) {
          const entry: GraphicalStaffEntry = endMeasure.staffEntries[i];
          if (this.hasVexFlowNote(entry) && entry.relInMeasureTimestamp?.lte(endTimeStamp)) {
            endStaffEntry = entry;
            break;
          }
        }
      }
      if (!this.hasVexFlowNote(endStaffEntry)) { // fix for rendering range set
        endStaffEntry = this.findBoundaryNoteEntry(endNoteMeasures, true);
      }
      if (endStaffLine !== startStaffLine) {
        graphicalOctaveShift.endsOnDifferentStaffLine = true;
        let lastMeasureOfFirstShift: GraphicalMeasure = this.findLastStafflineMeasure(startStaffLine);
        if (lastMeasureOfFirstShift === undefined) { // TODO handle this case correctly (e.g. when no staffentries found above or drawUpToMeasureNumber set)
          lastMeasureOfFirstShift = endMeasure;
        }
        const lastNoteOfFirstShift: GraphicalStaffEntry = this.findBoundaryNoteEntry([lastMeasureOfFirstShift], true);
        graphicalOctaveShift.setEndNote(lastNoteOfFirstShift);
        graphicalOctaveShift.graphicalEndAtMeasureEnd = true;
        graphicalOctaveShift.endMeasure = lastMeasureOfFirstShift;

        const systemsInBetweenCount: number = endStaffLine.ParentMusicSystem.Id - startStaffLine.ParentMusicSystem.Id;
        if (systemsInBetweenCount > 0) {
          //Loop through the stafflines in between to the end
          for (let i: number = startStaffLine.ParentMusicSystem.Id; i < endStaffLine.ParentMusicSystem.Id; i++) {
            const idx: number = i + 1;
            const nextShiftMusicSystem: MusicSystem = this.musicSystems[idx];
            let nextShiftStaffline: StaffLine; // not always = nextShiftMusicSystem.StaffLines[staffIndex], e.g. when first instrument invisible
            for (const staffline of nextShiftMusicSystem.StaffLines) {
              if (staffline.ParentStaff.idInMusicSheet === staffIndex) {
                nextShiftStaffline = staffline;
                break;
              }
            }
            if (!nextShiftStaffline) { // shouldn't happen
              continue;
            }
            const nextShiftFirstMeasure: GraphicalMeasure = nextShiftStaffline.Measures[0];
            // Shift starts on the first measure
            const nextOctaveShift: VexFlowOctaveShift = new VexFlowOctaveShift(octaveShift, nextShiftFirstMeasure.PositionAndShape);
            nextOctaveShift.staffScale = nextShiftStaffline.Scale;
            let nextShiftLastMeasure: GraphicalMeasure = this.findLastStafflineMeasure(nextShiftStaffline);
            if (!nextShiftLastMeasure) {
              // nothing on this staff in this system (e.g. a measure of only grace notes on another staff, split off to
              //   break the system): no note to draw the octave shift from, it goes on in the next system.
              continue;
            }

            if (i < endStaffLine.ParentMusicSystem.Id - 1 || endIsClipped) {
              // "in-between" staffline before the staffline where the octave shift ends, or the last one drawn when it goes on after
              //   the drawn range: make octave shift go to end of staffline
              nextOctaveShift.endsOnDifferentStaffLine = true;
              nextOctaveShift.graphicalEndAtMeasureEnd = true;
              nextOctaveShift.endMeasure = nextShiftLastMeasure;
              // this is tested by the sample test_octaveshift_multiline_grace_notes.musicxml (see PR #1646)
            }
            // (the first measure of the system can have nothing on this staff, like the system above)
            const firstNote: GraphicalStaffEntry = this.findBoundaryNoteEntry(nextShiftStaffline.Measures);
            let lastNote: GraphicalStaffEntry = this.findBoundaryNoteEntry([nextShiftLastMeasure], true);

            //If the end measure's staffline is the ending staffline, this endMeasure is the end of the shift
            if (endMeasure.ParentStaffLine === nextShiftStaffline) {
              nextShiftLastMeasure = endMeasure;
              lastNote = endStaffEntry;
            }

            if (lastNote.graphicalVoiceEntries.length === 1 &&
              lastNote.graphicalVoiceEntries[0].notes.length === 1 &&
              lastNote.graphicalVoiceEntries[0].notes[0].sourceNote.isWholeMeasureNote()
            ) {
              // also draw octaveshift until end of measure if we have a whole note that goes over the whole measure
              nextOctaveShift.graphicalEndAtMeasureEnd = true;
              nextOctaveShift.endMeasure = nextShiftLastMeasure;
            }

            const logPrefix: string = "VexFlowMusicSheetCalculator.calculateSingleOctaveShift: ";
            if (!firstNote) {
              log.warn(logPrefix + "no firstNote found");
            }
            if (!lastNote) {
              log.warn(logPrefix + "no lastNote found");
            }
            nextOctaveShift.setStartNote(firstNote);
            const endIdx: number = endMeasure.ParentStaffLine === nextShiftStaffline && octaveShift.endVoiceEntryIndex > 0 && !endIsClipped
              ? octaveShift.endVoiceEntryIndex : -1;
            nextOctaveShift.setEndNote(lastNote, endIdx);
            nextShiftStaffline.OctaveShifts.push(nextOctaveShift);
            this.calculateOctaveShiftSkyBottomLine(firstNote, lastNote, nextOctaveShift, nextShiftStaffline);
          }
        }

        this.calculateOctaveShiftSkyBottomLine(startStaffEntry, lastNoteOfFirstShift, graphicalOctaveShift, startStaffLine);
      } else if (endIsClipped) {
        // it goes on after the drawn range: draw it like a bracket going on in the next system
        graphicalOctaveShift.setEndNote(endStaffEntry);
        graphicalOctaveShift.endsOnDifferentStaffLine = true;
        graphicalOctaveShift.graphicalEndAtMeasureEnd = true;
        this.calculateOctaveShiftSkyBottomLine(startStaffEntry, endStaffEntry, graphicalOctaveShift, startStaffLine);
      } else {
        graphicalOctaveShift.setEndNote(endStaffEntry, octaveShift.endVoiceEntryIndex > 0 ? octaveShift.endVoiceEntryIndex : -1);
        this.calculateOctaveShiftSkyBottomLine(startStaffEntry, endStaffEntry, graphicalOctaveShift, startStaffLine);
      }
      startStaffLine.OctaveShifts.push(graphicalOctaveShift);
    } else {
      log.warn("End measure or staffLines for octave shift are undefined! This should not happen!");
    }
  }

  private hasVexFlowNote(entry: GraphicalStaffEntry): boolean {
    return entry?.graphicalVoiceEntries.some(voiceEntry => !!(voiceEntry as VexFlowVoiceEntry).vfStaveNote) ?? false;
  }

  /** Instruction-only entries carry key/clef changes but cannot anchor a line or bracket. */
  private findBoundaryNoteEntry(measures: GraphicalMeasure[], fromEnd: boolean = false): GraphicalStaffEntry {
    const step: number = fromEnd ? -1 : 1;
    for (let m: number = fromEnd ? measures.length - 1 : 0; m >= 0 && m < measures.length; m += step) {
      const entries: GraphicalStaffEntry[] = measures[m].staffEntries;
      for (let e: number = fromEnd ? entries.length - 1 : 0; e >= 0 && e < entries.length; e += step) {
        if (this.hasVexFlowNote(entries[e])) {
          return entries[e];
        }
      }
    }
  }

  /** Finds the last staffline measure with a note that can anchor an expression. */
  protected findLastStafflineMeasure(staffline: StaffLine): GraphicalMeasure {
    return this.findBoundaryNoteEntry(staffline.Measures, true)?.parentMeasure;
  }

  /** Finds the first staffline measure with a note that can anchor an expression. */
  protected findFirstStafflineMeasure(staffline: StaffLine): GraphicalMeasure {
    return this.findBoundaryNoteEntry(staffline.Measures)?.parentMeasure;
  }

  protected calculateSinglePedal(sourceMeasure: SourceMeasure, multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
    // calculate absolute Timestamp and startStaffLine (and EndStaffLine if needed)
    const pedal: Pedal = multiExpression.PedalStart;

    const startTimeStamp: Fraction = pedal.ParentStartMultiExpression.Timestamp;
    const endTimeStamp: Fraction = pedal.ParentEndMultiExpression?.Timestamp;

    const minMeasureToDrawIndex: number = this.rules.MinMeasureToDrawIndex;
    const maxMeasureToDrawIndex: number = this.rules.MaxMeasureToDrawIndex;

    let startStaffLine: StaffLine = this.graphicalMusicSheet.MeasureList[measureIndex][staffIndex].ParentStaffLine;
    if (!startStaffLine) { // fix for rendering range set. all of these can probably be done cleaner.
      startStaffLine = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex].ParentStaffLine;
    }
    let endMeasure: GraphicalMeasure = undefined;
    if (pedal.ParentEndMultiExpression) {
      endMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(pedal.ParentEndMultiExpression.SourceMeasureParent,
                                                                                          staffIndex);
    } else {
      //return; // also possible: don't handle faulty pedal without end
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true); // get last rendered measure
    }
    // the indices, not the measure number: with a pickup measure, that is the index, so a line starting in the first measure
    //   drawn was cut off and one ending right after the last measure drawn wasn't drawn; and it can repeat, see calculateRehearsalMark()
    const endIsClipped: boolean = endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex;
    if (endIsClipped) { // ends in measure not rendered
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true);
    }
    let startMeasure: GraphicalMeasure = undefined;
    if (pedal.ParentEndMultiExpression) {
      startMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(pedal.ParentStartMultiExpression.SourceMeasureParent,
        staffIndex);
    } else {
      startMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(
        pedal.ParentStartMultiExpression.SourceMeasureParent,
        staffIndex);
      if (!startMeasure) {
        startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
      }
      //console.log("no end multi expression for start measure " + startMeasure.MeasureNumber);
    }
    const startIsClipped: boolean = startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex;
    if (startIsClipped) { // starts before range of measures selected to render
      startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
      startStaffLine = startMeasure.ParentStaffLine;
    }

    if (startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        startMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex) {
      // completely out of drawing range, don't draw anything
      return;
    }

    let endStaffLine: StaffLine = endMeasure.ParentStaffLine;
    if (!endStaffLine) {
      endStaffLine = startStaffLine;
    }
    if (endMeasure && startStaffLine && endStaffLine) {
      let openEnd: boolean = false;
      const startNoteMeasures: GraphicalMeasure[] = startIsClipped ? startStaffLine.Measures : [startMeasure];
      const endNoteMeasures: GraphicalMeasure[] = endIsClipped ? endStaffLine.Measures : [endMeasure];
      if (startStaffLine !== endStaffLine || endIsClipped) {
        openEnd = true;
      }
      // calculate GraphicalPedal and RelativePositions
      const graphicalPedal: VexFlowPedal = new VexFlowPedal(pedal, startStaffLine.PositionAndShape, false, openEnd);
      if (startIsClipped) {
        // pressed at the first note of the drawn range, where playing starts: no change notch, the change is before the range
        graphicalPedal.ChangeBegin = false;
      }
      if (endIsClipped) {
        // it goes on after the drawn range: draw its end like that of a pedal going on in the next system
        graphicalPedal.ChangeEnd = false;
        if (graphicalPedal.pedalSymbol === MusicSymbol.PEDAL_SYMBOL) {
          graphicalPedal.ReleaseText = " ";
        }
      }
      graphicalPedal.setEndsStave(endMeasure, endTimeStamp); // unfortunately this can't already be checked in ExpressionReader
      // calculate RelativePosition
      // (a clipped start or end lies in a measure that isn't drawn: the first or last note of the drawn range)
      let startStaffEntry: GraphicalStaffEntry = startIsClipped ? undefined : startMeasure.findGraphicalStaffEntryFromTimestamp(startTimeStamp);
      if (!this.hasVexFlowNote(startStaffEntry)) { // fix for rendering range set
        startStaffEntry = this.findBoundaryNoteEntry(startNoteMeasures);
      }
      let endStaffEntry: GraphicalStaffEntry = endIsClipped ? undefined : endMeasure.findGraphicalStaffEntryFromTimestamp(endTimeStamp);
      if (!this.hasVexFlowNote(endStaffEntry)) { // fix for rendering range set
        endStaffEntry = this.findBoundaryNoteEntry(endNoteMeasures, true);
        // TODO can be undefined if no notes in end measure
      }
      if (!graphicalPedal.setStartNote(startStaffEntry)){
        return;
      }
      graphicalPedal.setBeginsStave(graphicalPedal.startNote.isRest(), startTimeStamp);

      if (endStaffLine !== startStaffLine) {
        if(graphicalPedal.pedalSymbol === MusicSymbol.PEDAL_SYMBOL){
          // this part draws no * (" "): it ends at the last note of its system, not at the end note in another system,
          //   which a later renderNext() batch can move after this system is drawn
          graphicalPedal.setEndNote(this.findBoundaryNoteEntry(startStaffLine.Measures, true) ?? endStaffEntry);
          graphicalPedal.setEndMeasure(endMeasure);
          graphicalPedal.ReleaseText = " ";
          graphicalPedal.CalculateBoundingBox();
          this.calculatePedalSkyBottomLine(graphicalPedal, startStaffLine);

          if (this.rules.RenderPedalContinuationSign) {
            // the systems in between, where the pedal is held throughout: no signs but (Ped.) at their start
            for (let i: number = startStaffLine.ParentMusicSystem.Id + 1; i < endStaffLine.ParentMusicSystem.Id; i++) {
              const staffline: StaffLine = this.musicSystems[i]?.StaffLines.find(line => line.ParentStaff.idInMusicSheet === staffIndex);
              const firstNoteInBetween: GraphicalStaffEntry = staffline ? this.findBoundaryNoteEntry(staffline.Measures) : undefined;
              if (!firstNoteInBetween) {
                continue; // nothing on this staff in this system
              }
              const pedalInBetween: VexFlowPedal = new VexFlowPedal(pedal, staffline.Measures[0].PositionAndShape);
              pedalInBetween.setStartNote(firstNoteInBetween);
              pedalInBetween.setEndNote(this.findBoundaryNoteEntry(staffline.Measures, true));
              pedalInBetween.setEndMeasure(CollectionUtil.getLastElement(staffline.Measures));
              pedalInBetween.DepressText = " ";
              pedalInBetween.ReleaseText = " ";
              pedalInBetween.ContinuesFromSystemBefore = true;
              staffline.Pedals.push(pedalInBetween);
              pedalInBetween.CalculateBoundingBox();
              this.calculatePedalSkyBottomLine(pedalInBetween, staffline);
            }
          }

          const nextPedalFirstMeasure: GraphicalMeasure = endStaffLine.Measures[0];
          // pedal starts on the first measure
          const nextPedal: VexFlowPedal = new VexFlowPedal(pedal, nextPedalFirstMeasure.PositionAndShape);
          graphicalPedal.setEndsStave(endMeasure, endTimeStamp);
          // (the first measure of the system can have nothing on this staff, e.g. a measure of only grace notes on another
          //   staff, split off to break the system)
          const firstNote: GraphicalStaffEntry = this.findBoundaryNoteEntry(endStaffLine.Measures);
          if(!nextPedal.setStartNote(firstNote)){
            return;
          }
          nextPedal.setEndNote(endStaffEntry);
          nextPedal.setEndMeasure(endMeasure);
          graphicalPedal.setEndMeasure(endMeasure);
          endStaffLine.Pedals.push(nextPedal);
          nextPedal.CalculateBoundingBox();
          nextPedal.DepressText = " ";
          nextPedal.ContinuesFromSystemBefore = true;
          nextPedal.ReleasedAtSystemStart = !endIsClipped && firstNote === endStaffEntry;
          if (endIsClipped) {
            nextPedal.ReleaseText = " ";
          }
          this.calculatePedalSkyBottomLine(nextPedal, endStaffLine);
        } else {
          let lastMeasureOfFirstShift: GraphicalMeasure = this.findLastStafflineMeasure(startStaffLine);
          if (lastMeasureOfFirstShift === undefined) { // TODO handle this case correctly (when drawUpToMeasureNumber etc set)
            lastMeasureOfFirstShift = endMeasure;
          }
          const lastNoteOfFirstShift: GraphicalStaffEntry = this.findBoundaryNoteEntry([lastMeasureOfFirstShift], true);
          graphicalPedal.setEndNote(lastNoteOfFirstShift);
          graphicalPedal.setEndMeasure(endMeasure);
          graphicalPedal.ChangeEnd = false;

          const systemsInBetweenCount: number = endStaffLine.ParentMusicSystem.Id - startStaffLine.ParentMusicSystem.Id;
          if (systemsInBetweenCount > 0) {
            //Loop through the stafflines in between to the end
            let currentCount: number = 1;
            for (let i: number = startStaffLine.ParentMusicSystem.Id; i < endStaffLine.ParentMusicSystem.Id; i++) {
              const nextPedalMusicSystem: MusicSystem = this.musicSystems[i + 1];
              let nextPedalStaffline: StaffLine; // not always = nextPedalMusicSystem.StaffLines[staffIndex], e.g. when first instrument invisible
              for (const staffline of nextPedalMusicSystem.StaffLines) {
                if (staffline.ParentStaff.idInMusicSheet === staffIndex) {
                  nextPedalStaffline = staffline;
                  break;
                }
              }
              let nextOpenEnd: boolean = false;
              let nextChangeEndFromParent: boolean = false;
              if (currentCount < systemsInBetweenCount || endIsClipped) {
                nextOpenEnd = true;
              } else {
                nextChangeEndFromParent = true;
              }
              currentCount++;
              if (!nextPedalStaffline) { // shouldn't happen
                continue;
              }
              const nextPedalFirstMeasure: GraphicalMeasure = nextPedalStaffline.Measures[0];
              // pedal starts on the first measure
              const nextPedal: VexFlowPedal = new VexFlowPedal(pedal, nextPedalFirstMeasure.PositionAndShape, true, nextOpenEnd);
              graphicalPedal.setEndsStave(endMeasure, endTimeStamp);
              nextPedal.ChangeBegin = false;
              if(nextChangeEndFromParent){
                nextPedal.ChangeEnd = pedal.ChangeEnd;
              } else {
                nextPedal.ChangeEnd = false;
              }
              let nextPedalLastMeasure: GraphicalMeasure = this.findLastStafflineMeasure(nextPedalStaffline);
              if (!nextPedalLastMeasure) {
                // nothing on this staff in this system (e.g. a measure of only grace notes on another staff, split off to
                //   break the system): the pedal is held through it, with no note to draw a line from.
                continue;
              }
              // (the first measure of the system can have nothing on this staff, like the system above)
              const firstNote: GraphicalStaffEntry = this.findBoundaryNoteEntry(nextPedalStaffline.Measures);
              let lastNote: GraphicalStaffEntry = this.findBoundaryNoteEntry([nextPedalLastMeasure], true);

              //If the end measure's staffline is the ending staffline, this endMeasure is the end of the pedal
              if (endMeasure.ParentStaffLine === nextPedalStaffline) {
                nextPedalLastMeasure = endMeasure;
                nextPedal.setEndMeasure(endMeasure);
                lastNote = endStaffEntry;
              } else {
                nextPedal.setEndMeasure(CollectionUtil.getLastElement(nextPedalStaffline.Measures));
              }
              if(!nextPedal.setStartNote(firstNote)){
                break;
              }
              nextPedal.setEndNote(lastNote);
              nextPedal.ContinuesFromSystemBefore = true;
              nextPedal.ReleasedAtSystemStart = !nextOpenEnd && firstNote === lastNote;
              graphicalPedal.setEndMeasure(endMeasure);
              nextPedalStaffline.Pedals.push(nextPedal);
              nextPedal.CalculateBoundingBox();
              this.calculatePedalSkyBottomLine(nextPedal, nextPedalStaffline);
            }
          }
          graphicalPedal.CalculateBoundingBox();
          this.calculatePedalSkyBottomLine(graphicalPedal, startStaffLine);
        }
      } else {
        graphicalPedal.setEndNote(endStaffEntry);
        graphicalPedal.setEndMeasure(endMeasure);
        graphicalPedal.CalculateBoundingBox();
        this.calculatePedalSkyBottomLine(graphicalPedal, startStaffLine);
      }
      startStaffLine.Pedals.push(graphicalPedal);
    } else {
      log.warn("End measure or staffLines for pedal are undefined! This should not happen!");
    }
  }

  protected calculateSingleWavyLine(sourceMeasure: SourceMeasure, multiExpression: MultiExpression, measureIndex: number, staffIndex: number): void {
    // calculate absolute Timestamp and startStaffLine (and EndStaffLine if needed)
    const wavyLine: WavyLine = multiExpression.WavyLineStart;

    const startTimeStamp: Fraction = wavyLine.ParentStartMultiExpression.Timestamp;
    const endTimeStamp: Fraction = wavyLine.ParentEndMultiExpression?.Timestamp;

    const minMeasureToDrawIndex: number = this.rules.MinMeasureToDrawIndex;
    const maxMeasureToDrawIndex: number = this.rules.MaxMeasureToDrawIndex;

    let startStaffLine: StaffLine = this.graphicalMusicSheet.MeasureList[measureIndex][staffIndex].ParentStaffLine;
    if (!startStaffLine) { // fix for rendering range set. all of these can probably be done cleaner.
      startStaffLine = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex].ParentStaffLine;
    }
    let endMeasure: GraphicalMeasure = undefined;
    if (wavyLine.ParentEndMultiExpression) {
      endMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(wavyLine.ParentEndMultiExpression.SourceMeasureParent,
                                                                                          staffIndex);
    } else {
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true); // get last rendered measure
    }
    // the indices, not the measure number: with a pickup measure, that is the index, so a line starting in the first measure
    //   drawn was cut off and one ending right after the last measure drawn wasn't drawn; and it can repeat, see calculateRehearsalMark()
    const endIsClipped: boolean = endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex;
    if (endIsClipped) { // ends in measure not rendered
      endMeasure = this.graphicalMusicSheet.getLastGraphicalMeasureFromIndex(staffIndex, true);
    }
    let startMeasure: GraphicalMeasure = undefined;
    if (wavyLine.ParentEndMultiExpression) {
      startMeasure = this.graphicalMusicSheet.getGraphicalMeasureFromSourceMeasureAndIndex(wavyLine.ParentStartMultiExpression.SourceMeasureParent,
                                                                                            staffIndex);
    } else {
      startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
    }
    const startIsClipped: boolean = startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex;
    if (startIsClipped) { // starts before range of measures selected to render
      startMeasure = this.graphicalMusicSheet.MeasureList[minMeasureToDrawIndex][staffIndex]; // first rendered measure
      startStaffLine = startMeasure.ParentStaffLine;
    }

    if (startMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        startMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex < minMeasureToDrawIndex ||
        endMeasure.parentSourceMeasure.measureListIndex > maxMeasureToDrawIndex) {
      // completely out of drawing range, don't draw anything
      return;
    }

    let endStaffLine: StaffLine = endMeasure.ParentStaffLine;
    if (!endStaffLine) {
      endStaffLine = startStaffLine;
    }
    if (endMeasure && startStaffLine && endStaffLine) {
      const graphicalWavyLine: VexFlowVibratoBracket = new VexFlowVibratoBracket(wavyLine, startStaffLine.PositionAndShape, startMeasure.ParentStaff.isTab);
      const startNoteMeasures: GraphicalMeasure[] = startIsClipped ? startStaffLine.Measures : [startMeasure];
      const endNoteMeasures: GraphicalMeasure[] = endIsClipped ? endStaffLine.Measures : [endMeasure];
      // calculate RelativePosition
      // (a clipped start or end lies in a measure that isn't drawn: the first or last note of the drawn range. The line goes on
      //   to the end of the measure from its last note there, like at the end of a system.)
      let startStaffEntry: GraphicalStaffEntry = startIsClipped ? undefined : startMeasure.findGraphicalStaffEntryFromTimestamp(startTimeStamp);
      if (!this.hasVexFlowNote(startStaffEntry)) { // fix for rendering range set
        startStaffEntry = this.findBoundaryNoteEntry(startNoteMeasures);
      }
      let endStaffEntry: GraphicalStaffEntry = endIsClipped ? undefined : endMeasure.findGraphicalStaffEntryFromTimestamp(endTimeStamp);
      if (!this.hasVexFlowNote(endStaffEntry)) { // fix for rendering range set
        endStaffEntry = this.findBoundaryNoteEntry(endNoteMeasures, true);
      }
      if (!graphicalWavyLine.setStartNote(startStaffEntry)) {
        return; // no start note found (e.g. no staff entries in the start measure), nothing to attach the wavy line to
      }

      if (endStaffLine !== startStaffLine) {
          let lastMeasureOfFirstShift: GraphicalMeasure = this.findLastStafflineMeasure(startStaffLine);
          if (lastMeasureOfFirstShift === undefined) { // e.g. when drawUpToMeasureNumber set, or no staffentries found above
            lastMeasureOfFirstShift = endMeasure;
          }
          const lastNoteOfFirstShift: GraphicalStaffEntry = this.findBoundaryNoteEntry([lastMeasureOfFirstShift], true);
          if (lastNoteOfFirstShift) {
            graphicalWavyLine.setEndNote(lastNoteOfFirstShift); // TODO maybe not best way to handle this. sample/situation where value is undefined unclear.
          }

          const systemsInBetweenCount: number = endStaffLine.ParentMusicSystem.Id - startStaffLine.ParentMusicSystem.Id;
          if (systemsInBetweenCount > 0) {
            for (let i: number = startStaffLine.ParentMusicSystem.Id; i < endStaffLine.ParentMusicSystem.Id; i++) {
              const nextWavyLineMusicSystem: MusicSystem = this.musicSystems[i + 1];
              let nextWavyLineStaffline: StaffLine; // not always = nextWavyLineMusicSystem.StaffLines[staffIndex], e.g. when first instrument invisible
              for (const staffline of nextWavyLineMusicSystem.StaffLines) {
                if (staffline.ParentStaff.idInMusicSheet === staffIndex) {
                  nextWavyLineStaffline = staffline;
                  break;
                }
              }
              if (!nextWavyLineStaffline) { // shouldn't happen
                continue;
              }
              const nextWavyLineFirstMeasure: GraphicalMeasure = nextWavyLineStaffline.Measures[0];
              // vibrato starts on the first measure
              const nextWavyLine: VexFlowVibratoBracket = new VexFlowVibratoBracket(wavyLine, nextWavyLineFirstMeasure.PositionAndShape,
                nextWavyLineStaffline.ParentStaff.isTab);
              // (the first measure of the system can have nothing on this staff, e.g. a measure of only grace notes on another
              //   staff, split off to break the system)
              const firstNote: GraphicalStaffEntry = this.findBoundaryNoteEntry(nextWavyLineStaffline.Measures);
              let lastNote: GraphicalStaffEntry = this.findBoundaryNoteEntry(nextWavyLineStaffline.Measures, true);
              //If the end measure's is the ending staffline, this endMeasure is the end of the wavy line
              if (endMeasure.ParentStaffLine === nextWavyLineStaffline) {
                lastNote = endStaffEntry;
              }

              if (!nextWavyLine.setStartNote(firstNote)) {
                continue; // no start note in this staffline (e.g. nothing on this staff in this system), skip only this segment
              }
              nextWavyLine.setEndNote(lastNote);
              nextWavyLineStaffline.WavyLines.push(nextWavyLine);
              nextWavyLine.CalculateBoundingBox();
              this.calculateWavyLineSkyBottomLine(nextWavyLine.startVfVoiceEntry, nextWavyLine.endVfVoiceEntry, nextWavyLine, nextWavyLineStaffline);
            }
          }
          graphicalWavyLine.CalculateBoundingBox();
          this.calculateWavyLineSkyBottomLine(graphicalWavyLine.startVfVoiceEntry, graphicalWavyLine.endVfVoiceEntry, graphicalWavyLine, startStaffLine);
      } else {
        graphicalWavyLine.setEndNote(endStaffEntry);
        if (wavyLine.ParentEndMultiExpression === wavyLine.ParentStartMultiExpression) {
          // it starts and stops at the same note, e.g. a trill line over one note from Dolet for Sibelius or MuseScore:
          //   trill-mark, wavy-line start and wavy-line stop
          graphicalWavyLine.coverEndNoteDuration();
        }
        graphicalWavyLine.CalculateBoundingBox();
        this.calculateWavyLineSkyBottomLine(graphicalWavyLine.startVfVoiceEntry, graphicalWavyLine.endVfVoiceEntry, graphicalWavyLine, startStaffLine);
      }
      startStaffLine.WavyLines.push(graphicalWavyLine);
    } else {
      log.warn("End measure or staffLines for wavy line are undefined! This should not happen!");
    }
  }

  private calculateWavyLineSkyBottomLine(startVfVoiceEntry: VexFlowVoiceEntry, endVfVoiceEntry: VexFlowVoiceEntry,
    vfVibratoBracket: VexFlowVibratoBracket, parentStaffline: StaffLine): void {
    // Vexflow draws the bracket from the stave of its start note (VibratoBracket.draw())
    const startStave: Vex.Flow.Stave = vfVibratoBracket.startNote.getStave();
    if (!vfVibratoBracket.endNote) { // e.g. if endNote undefined
      endVfVoiceEntry = startVfVoiceEntry;
      // TODO maybe not best way to handle this. sample/situation where value is undefined unclear.
    }
    if (!startVfVoiceEntry.parentStaffEntry.parentMeasure.ParentMusicSystem ||
        !endVfVoiceEntry.parentStaffEntry.parentMeasure.ParentMusicSystem) {
      return;
    }
    let headroom: number;
    let trillStartX: number = 0;
    let trillEndX: number = 0;
    let trillSkyline: number = Infinity;
    let trillWavyLineBottom: number = Infinity;
    // the trill mark and the wavy line scale with the staff. Vexflow counts lines in the stave's line distance: units / scale.
    const scale: number = parentStaffline.Scale;
    const TRILL_HEIGHT: number = 1.85 * scale;

    let startX: number = startVfVoiceEntry.PositionAndShape.AbsolutePosition.x + startVfVoiceEntry.PositionAndShape.BorderLeft;
    if (startVfVoiceEntry.parentVoiceEntry?.OrnamentContainer?.GetOrnament === OrnamentEnum.Trill) {
      trillStartX = startX;
      //Width of trill mark
      startX += 2 * scale;
      trillEndX = startX;
      //Since the trill mark is not managed or calculated by our bounding boxes, we have to get the location this way
      //Also at this point the skyline has already been updated with the trill mark. So we can't determine if it should go lower
      //Need to trust Vexflow later on, unless the wavy line must be rendered higher
      trillSkyline = parentStaffline.SkyBottomLineCalculator.getSkyLineMinInRange(trillStartX, trillEndX);
      //height of the trill mark
      trillWavyLineBottom = trillSkyline + TRILL_HEIGHT;
    }

    let stopX: number = undefined;
    //If the end of the line is the last note in the measure, go all the way to the end of the stave
    if(vfVibratoBracket.ToEndOfStopStave) {
      //vexflow backs off by 1 unit (10 pixels) from stave edge, scaled with the staff
      stopX = endVfVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.AbsolutePosition.x +
        endVfVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.BorderRight - 1 * scale;
    } else if (vfVibratoBracket.nextVfVoiceEntry) {
      //Up to the next note, in front of its modifiers (in its bounding box). Vexflow backs off by 0.5 units (5 pixels)
      const nextNoteBox: BoundingBox = vfVibratoBracket.nextVfVoiceEntry.PositionAndShape;
      stopX = nextNoteBox.AbsolutePosition.x + nextNoteBox.BorderLeft - 0.5 * scale;
    } else {
      stopX = endVfVoiceEntry.PositionAndShape.AbsolutePosition.x + endVfVoiceEntry.PositionAndShape.BorderRight;
      //Take into account in-staff clefs associated with the staff entry (they modify the bounding box position)
      const vfClefBefore: Vex.Flow.ClefNote = (endVfVoiceEntry.parentStaffEntry as VexFlowStaffEntry).vfClefBefore;
      if (vfClefBefore) {
        const clefWidth: number = vfClefBefore.getWidth() / 10;
        stopX += clefWidth;
      }
    }

    headroom = parentStaffline.SkyBottomLineCalculator.getSkyLineMinInRange(startX, stopX);
    if (headroom === Infinity) { // will cause Vexflow error
      return;
    }
    if (headroom >= trillSkyline) {
      // Nothing in the way reaches above the top of the trill mark. But the line, drawn level with the trill mark, reaches down to
      //   about its bottom: so what's higher than that is in its way too, e.g. notes with ledger lines or a measure number.
      //   Not the trill mark itself, though, which the skyline still has after trillEndX (its glyph is centered on the note head):
      //   so from 1 unit further on.
      headroom = startX + 1 * scale < stopX ? parentStaffline.SkyBottomLineCalculator.getSkyLineMinInRange(startX + 1 * scale, stopX) : Infinity;
    }
    // The line at which Vexflow draws the bracket as with its stave's text position at y (relative to the staffline): it counts
    //   the line from the stave's text position (Stave.getYForTopText()), and the bracket's default line is 1.
    const bracketLineAt: (y: number) => number = (y: number): number => 1 - startStave.options.top_text_position - y / scale;
    //If somewhere in our wavy line path we have to render higher than where the trill mark is set...
    if (headroom < trillWavyLineBottom) {
      // Raises the bracket and the trill mark by themselves, not by raising the text position of the start and end staves: that
      //   also raised the other marks placed from it there, e.g. a fermata on the end note, after the skyline was calculated, so
      //   the skyline didn't have them (see VexFlowOctaveShift.getTextBracket()).
      vfVibratoBracket.line = bracketLineAt(headroom);
      if (trillStartX !== trillEndX) {
        this.raiseTrillMark(startVfVoiceEntry, startStave.getYForLine(headroom / scale));
      }
      //A decent enough approximation. Better than recalculating via Canvas or SVG sampling
      parentStaffline.SkyBottomLineCalculator.updateSkyLineInRange(trillStartX, trillEndX, headroom - TRILL_HEIGHT);
    } else { //Else just render where Vexflow has set the trill mark
      vfVibratoBracket.line = bracketLineAt(trillWavyLineBottom);
      headroom = trillWavyLineBottom;
    }
    //Update skyline to include height of the wavy line
    headroom -= vfVibratoBracket.PositionAndShape.Size.height;
    if (startX <= stopX) {
      parentStaffline.SkyBottomLineCalculator.updateSkyLineInRange(startX, stopX, headroom);
    }
  }

  /**
   * Raises the trill mark above a voice entry's note to a wavy line raised over what is in its way (see
   * calculateWavyLineSkyBottomLine()), as if the text position of its stave was there: its bottom to y, unless it is higher.
   * By its y_shift, which VexFlowMusicSheetCalculator.calculateMeasureXLayout() resets for every render.
   * @param y the y of the wavy line's bottom, in the stave's coordinates (pixels)
   */
  private raiseTrillMark(voiceEntry: VexFlowVoiceEntry, y: number): void {
    const modifiers: any[] = (voiceEntry.vfStaveNote as any)?.getModifiers() ?? [];
    const trill: any = modifiers.find((modifier: any) =>
      modifier.getCategory?.() === "ornaments" && modifier.type === "tr" && modifier.getPosition() === VF.Modifier.Position.ABOVE);
    if (!trill) {
      return;
    }
    // where it is drawn now (with its y_shift, e.g. outside a slur, see GraphicalSlur.placeArticulationsOutside()), counted
    //   from the stave's text position or from the note, whichever is higher (Ornament.getRenderXY())
    const bottom: number = trill.getExtent().bottom;
    const raisedBottom: number = Math.min(y + (trill.y_shift ?? 0), bottom);
    trill.setYShift((trill.y_shift ?? 0) + raisedBottom - bottom);
  }

  private pedalLineToY(line: number, staffLine: StaffLine): number {
    return (line + 3 + (staffLine.StaffLines.length - 1)) * staffLine.Scale;
  }

  private pedalYToLine(y: number, staffLine: StaffLine): number {
    return y / staffLine.Scale - 3 - (staffLine.StaffLines.length - 1);
  }

  /**
   * Places a pedal below its staff line: at the height of the other pedals of the staff line (they are drawn at one height,
   * the lowest one any of them needs), and below what is above its signs (Ped., *) and its line, e.g. a beam below the staff.
   * The bottom line gets the space of the pedals only after all of them are placed, see updateBottomLinesWithPedals(),
   * so a pedal isn't pushed below the space of a pedal placed before it, e.g. one released where it is pressed.
   */
  private calculatePedalSkyBottomLine(vfPedal: VexFlowPedal, parentStaffline: StaffLine): void {
      const pedalMarking: any = vfPedal.getPedalMarking();
      // VexFlow counts lines in the stave's line distance: units / scale
      const scale: number = parentStaffline.Scale;
      //VF adds 3 lines to whatever the pedal line is set to.
      //VF also measures from the bottom line, whereas our bottom line is from the top staff line
      const yLineForPedalMarking: number = this.pedalLineToY(pedalMarking.line, parentStaffline);
      let footroom: number = (parentStaffline.StaffLines.length - 1) * scale;
      //Find the highest foot room in our staffline
      for (const otherPedal of parentStaffline.Pedals) {
        const otherPedalMarking: any = (otherPedal as VexFlowPedal).getPedalMarking();
        const yLineForOtherPedalMarking: number = this.pedalLineToY(otherPedalMarking.line, parentStaffline);
        footroom = Math.max(yLineForOtherPedalMarking, footroom);
      }
      const ranges: { signs: number[][], line: number[] } = this.getPedalXRanges(vfPedal, pedalMarking);
      // VexFlow draws the Ped. and * signs above their baseline at footroom + 1 (getYForBottomText() counts the lines from
      //   the one below the staff), the Ped. sign signHeight tall, the * sign a bit less.
      //   So a sign's top is this far above the footroom, which has to be at least this far below the bottom line under the sign.
      const signHeight: number = pedalMarking.render_options.glyph_point_size / 20; // 2 units
      const signTopAboveFootroom: number = signHeight - scale + this.rules.PedalSignMarginToBottomLine * scale;
      for (const [startX, stopX] of ranges.signs) {
        footroom = Math.max(parentStaffline.SkyBottomLineCalculator.getBottomLineMaxInRange(startX, stopX) + signTopAboveFootroom, footroom);
      }
      if (ranges.line) {
        // the line's hooks reach up to the footroom
        footroom = Math.max(parentStaffline.SkyBottomLineCalculator.getBottomLineMaxInRange(ranges.line[0], ranges.line[1]), footroom);
      }
      if (footroom === Infinity) { // will cause Vexflow error
        return;
      }
      if (vfPedal.EndSymbolPositionAndShape) {
        // by default, a sign's top 3 units below the staff
        footroom = Math.max(yLineForPedalMarking + signHeight * 2, footroom);
      } else {
        const bracketHeight: number = pedalMarking.render_options.bracket_height / 10;
        //Whatever is currently lower - the set render height of the begin vf stave, the set render height of the end vf stave,
        //or the bottom line. Use that as the render height of both staves
        footroom = Math.max(footroom, yLineForPedalMarking + bracketHeight);
      }
      vfPedal.setLine(this.pedalYToLine(footroom, parentStaffline));
      //If our current pedal is below the other pedals in this staffline, set them all to this height
      for (const otherPedal of parentStaffline.Pedals) {
        const vfOtherPedal: VexFlowPedal = otherPedal as VexFlowPedal;
        const otherPedalMarking: any = vfOtherPedal.getPedalMarking();
        const yLineForOtherPedalMarking: number = this.pedalLineToY(otherPedalMarking.line, parentStaffline);
        //Only do these changes if current footroom is higher
        if (footroom > yLineForOtherPedalMarking) {
          vfOtherPedal.setLine(this.pedalYToLine(footroom, parentStaffline));
        }
      }
  }

  /**
   * Returns the x ranges (relative to the staff line, as while the layout is calculated) in which a pedal is drawn:
   * its Ped. and * signs, if it draws them (" " as their text: the pedal goes on from or into another system),
   * and its line (with hooks), see VexFlow's PedalMarking.
   * @param vfPedal The pedal
   * @param pedalMarking Its VexFlow pedal marking, see VexFlowPedal.getPedalMarking()
   * @returns the [start, stop] ranges of the signs, and of the line, undefined for the sign style
   */
  private getPedalXRanges(vfPedal: VexFlowPedal, pedalMarking: any): { signs: number[][], line: number[] } {
      const endVfVoiceEntry: VexFlowVoiceEntry = vfPedal.endVfVoiceEntry;
      let endBbox: BoundingBox = endVfVoiceEntry?.PositionAndShape;
      if (!endBbox) {
        endBbox = vfPedal.endMeasure.PositionAndShape;
      }
      //Just for shorthand. Easier readability below
      const PEDAL_STYLES_ENUM: any = Vex.Flow.PedalMarking.Styles;
      //VF Uses a margin offset for rendering. Take this into account
      const pedalMarkingMarginXOffset: number = pedalMarking.render_options.text_margin_right / 10;
      // the signs and their offsets scale with the staff
      const signScale: number = pedalMarking.render_options.staff_scale;
      //TODO: Most of this should be in the bounding box calculation
      let startX: number = vfPedal.startVfVoiceEntry.PositionAndShape.AbsolutePosition.x - pedalMarkingMarginXOffset;
      const startsWithSign: boolean = pedalMarking.style === PEDAL_STYLES_ENUM.MIXED ||
        pedalMarking.style === PEDAL_STYLES_ENUM.MIXED_OPEN_END;
      if (vfPedal.ContinuesFromSystemBefore ||
        pedalMarking.BeginsStave && pedalMarking.style !== PEDAL_STYLES_ENUM.TEXT) {
        // from the stave's note start, after its clef, key and time signature (PedalMarking.BeginsStave): going on from the
        //   system before, with (Ped.) there if it has the sign (PedalMarking.drawContinuationSign()), or a line pressed at a rest
        //   at the start of the measure (Pedal.BeginsStave), e.g. a whole-measure rest, which is centered in the measure, like the
        //   hidden one MuseScore 3 writes in the first voice when the notes are in the second (the sign style draws at the rest)
        const firstMeasure: GraphicalMeasure = vfPedal.startVfVoiceEntry.parentStaffEntry.parentMeasure;
        const stave: Vex.Flow.Stave = (firstMeasure as VexFlowMeasure).getVFStave();
        startX = firstMeasure.PositionAndShape.AbsolutePosition.x + (stave.getNoteStartX() - stave.getX()) / 10;
        if (startsWithSign) {
          // its Ped. sign there, as at a note
          startX -= 1 * signScale;
        }
      } else if (startsWithSign || pedalMarking.style === PEDAL_STYLES_ENUM.TEXT) {
        //Accomodate the Ped. sign
        startX -= 1 * signScale;
      }
      const signs: number[][] = [];
      if (pedalMarking.ContinuationSign) {
        signs.push([startX, startX + pedalMarking.getContinuationSignWidth() / 10]);
      }
      //We have the two seperate symbols, with two bounding boxes
      if (vfPedal.EndSymbolPositionAndShape) {
        if (vfPedal.DepressText !== " ") {
          //Width of the Ped. symbol
          signs.push([startX, startX + 3.4 * signScale]);
        }
        if (vfPedal.ReleaseText !== " ") {
          let startX2: number = endBbox.AbsolutePosition.x - pedalMarkingMarginXOffset;
          if (vfPedal.ChangeEnd) {
            // pressed again at the end note: the * left of the next pedal's Ped. sign there, see PedalMarking.drawText()
            startX2 += pedalMarking.getChangeReleaseXShift() / 10;
          }
          //Width of * symbol
          signs.push([startX2, startX2 + 1.5 * signScale]);
        }
        return { signs, line: undefined };
      }
      if (startsWithSign) {
        signs.push([startX, startX + 3.4 * signScale]);
      }
      let stopX: number = undefined;
      if(pedalMarking.EndsStave){
        if(endVfVoiceEntry){
          stopX = endVfVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.AbsolutePosition.x +
            endVfVoiceEntry.parentStaffEntry.parentMeasure.PositionAndShape.Size.width - pedalMarkingMarginXOffset;

        } else {
          stopX = endBbox.AbsolutePosition.x + endBbox.Size.width;
        }
      } else {
        switch (pedalMarking.style) {
          case PEDAL_STYLES_ENUM.BRACKET_OPEN_END:
          case PEDAL_STYLES_ENUM.BRACKET_OPEN_BOTH:
          case PEDAL_STYLES_ENUM.MIXED_OPEN_END: {
            // going on in the next system: to the end of the system, before courtesy signatures (PedalMarking.drawBracketed())
            const lastMeasure: GraphicalMeasure = endVfVoiceEntry?.parentStaffEntry.parentMeasure;
            stopX = lastMeasure ?
              lastMeasure.PositionAndShape.AbsolutePosition.x + lastMeasure.PositionAndShape.Size.width - (lastMeasure.endInstructionsWidth ?? 0) :
              endBbox.AbsolutePosition.x + endBbox.BorderRight - pedalMarkingMarginXOffset;
          }
          break;
          default:
            stopX = endBbox.AbsolutePosition.x + endBbox.BorderLeft - pedalMarkingMarginXOffset;
          break;
        }
      }
      //Take into account in-staff clefs associated with the staff entry (they modify the bounding box position)
      const vfClefBefore: Vex.Flow.ClefNote = (endVfVoiceEntry?.parentStaffEntry as VexFlowStaffEntry)?.vfClefBefore;
      if (vfClefBefore) {
        const clefWidth: number = vfClefBefore.getWidth() / 10;
        stopX += clefWidth;
      }
      if (startX > stopX) { // TODO hotfix for skybottomlinecalculator after pedal no endNote fix
        return { signs, line: [stopX, startX] };
      }
      return { signs, line: [startX, stopX] };
  }

  /**
   * Updates the bottom lines with the space the pedals take, once all of them are placed (see calculatePedalSkyBottomLine()):
   * under a sign down to a unit below it, under a line down to the line.
   */
  protected updateBottomLinesWithPedals(): void {
    for (const musicSystem of this.musicSystems) {
      for (const staffLine of musicSystem.StaffLines) {
        for (const pedal of staffLine.Pedals) {
          const vfPedal: VexFlowPedal = pedal as VexFlowPedal;
          const pedalMarking: any = vfPedal.getPedalMarking();
          const footroom: number = this.pedalLineToY(pedalMarking.line, staffLine);
          const ranges: { signs: number[][], line: number[] } = this.getPedalXRanges(vfPedal, pedalMarking);
          // a sign's bottom is at footroom + 1, see calculatePedalSkyBottomLine()
          const signHeight: number = pedalMarking.render_options.glyph_point_size / 20;
          for (const [startX, stopX] of ranges.signs) {
            staffLine.SkyBottomLineCalculator.updateBottomLineInRange(startX, stopX, footroom + signHeight);
          }
          if (ranges.line) {
            const bracketHeight: number = pedalMarking.render_options.bracket_height / 10;
            staffLine.SkyBottomLineCalculator.updateBottomLineInRange(ranges.line[0], ranges.line[1], footroom + bracketHeight);
          }
        }
      }
    }
  }

  private calculateOctaveShiftSkyBottomLine(startStaffEntry: GraphicalStaffEntry, endStaffEntry: GraphicalStaffEntry,
                                            vfOctaveShift: VexFlowOctaveShift, parentStaffline: StaffLine): void {
    if (!endStaffEntry) {
      log.warn("octaveshift: no endStaffEntry");
      return;
    }
    let endBbox: BoundingBox = endStaffEntry.PositionAndShape;
    if (vfOctaveShift.graphicalEndAtMeasureEnd) {
      endBbox = endStaffEntry.parentMeasure.PositionAndShape;
    }
    let startXOffset: number = startStaffEntry.PositionAndShape.Size.width;
    let endXOffset: number = endBbox.Size.width;

    //Vexflow renders differently with rests
    if (startStaffEntry.hasOnlyRests()) {
      startXOffset = -startXOffset;
    } else {
      startXOffset /= 2;
    }

    if (!vfOctaveShift.graphicalEndAtMeasureEnd) {
      if (!endStaffEntry.hasOnlyRests()) {
        endXOffset /= 2;
      } else {
        endXOffset *= 2;
      }
      if (startStaffEntry === endStaffEntry) {
        endXOffset *= 2;
      }
    }

    let startX: number = startStaffEntry.PositionAndShape.AbsolutePosition.x - startXOffset;
    let stopX: number = endBbox.AbsolutePosition.x + endXOffset;
    if (startX > stopX) {
      // very rare case of the start staffentry being before end staffentry. would lead to error in skybottomline. See #1281
      // reverse startX and endX
      const oldStartX: number = startX;
      startX = stopX;
      stopX = oldStartX;
    }

    vfOctaveShift.PositionAndShape.Size.width = stopX - startX;
    const textBracket: VF.TextBracket = vfOctaveShift.getTextBracket();
    const fontSize: number = (textBracket as any).font.size / 10;

    if ((<any>textBracket).position === VF.TextBracket.Positions.TOP) {
      // Math.ceil with a small tolerance: the geometric skyline calculation gives exact values where
      // the pixel-based one snapped to pixels (often exact integers, e.g. a note top exactly 1 unit
      // above the staff), and without the tolerance, a skyline minimum a fraction of a pixel inside
      // an integer boundary would lose a whole unit of headroom to the ceil (e.g. ceil(-0.97) = 0,
      // putting the octave bracket into the note, see test_octaveshift_extragraphicalmeasure).
      // The tolerance is smaller than the pixel-based values' granularity (0.1), so their results are unchanged.
      // in whole staff spaces of the scaled staff: the bracket goes a staff space above this
      const scale: number = parentStaffline.Scale;
      const skyLineMin: number = parentStaffline.SkyBottomLineCalculator.getSkyLineMinInRange(startX, stopX);
      const headroom: number = Math.ceil(skyLineMin / scale - 0.05) * scale;
      if (headroom === Infinity) { // will cause Vexflow error
        return;
      }
      vfOctaveShift.textPosition = Math.abs(headroom);
      parentStaffline.SkyBottomLineCalculator.updateSkyLineInRange(startX, stopX, headroom - fontSize * 2);
    } else {
      const footroom: number = parentStaffline.SkyBottomLineCalculator.getBottomLineMaxInRange(startX, stopX);
      if (footroom === Infinity) { // will cause Vexflow error
        return;
      }
      vfOctaveShift.textPosition = footroom;
      //Vexflow positions top vs. bottom text in a slightly inconsistent way it seems
      parentStaffline.SkyBottomLineCalculator.updateBottomLineInRange(startX, stopX, footroom + fontSize * 1.5);
    }
  }

  /**
   * Calculate all the textual and symbolic [[RepetitionInstruction]]s (e.g. dal segno) for a single [[SourceMeasure]].
   * @param repetitionInstruction
   * @param measureIndex
   */
  protected calculateWordRepetitionInstruction(repetitionInstruction: RepetitionInstruction, measureIndex: number): void {
    // find first visible StaffLine
    let uppermostMeasure: VexFlowMeasure = undefined;
    const measures: VexFlowMeasure[] = <VexFlowMeasure[]>this.graphicalMusicSheet.MeasureList[measureIndex];
    for (let idx: number = 0, len: number = measures.length; idx < len; ++idx) {
      const graphicalMeasure: VexFlowMeasure = measures[idx];
      if (graphicalMeasure && graphicalMeasure.ParentStaffLine && graphicalMeasure.ParentStaff.isVisible()) {
        uppermostMeasure = <VexFlowMeasure>graphicalMeasure;
        break;
      }
    }
    // ToDo: feature/Repetitions
    // now create corresponding graphical symbol or Text in VexFlow:
    // use top measure and staffline for positioning.
    if (uppermostMeasure) {
      const repetition: VF.Repetition = uppermostMeasure.addWordRepetition(repetitionInstruction);
      if (repetitionInstruction.type === RepetitionInstructionEnum.Ending) {
        this.staffLinesWithVoltas.add(uppermostMeasure.ParentStaffLine);
      } else {
        this.placeWordRepetitionInSkyline(uppermostMeasure, repetition);
      }
    }
  }

  /** Place each continuous stretch of ending brackets at one height per staff line. A word can reach into the previous
   *  measure, e.g. a D.C. al Coda in a narrow measure (#2034). Reserving the bracket measure by measure pushed the
   *  word above the previous segment, then the next segment above the word, leaving a step in the bracket. */
  protected layoutVoltas(): void {
    for (const staffLine of this.staffLinesWithVoltas) {
      const voltas: VF.Volta[][] = staffLine.Measures.map((measure: GraphicalMeasure): VF.Volta[] => measure instanceof VexFlowMeasure
        ? measure.getVFStave().getModifiers().filter((modifier): modifier is VF.Volta => modifier instanceof VF.Volta) : []);
      // If a measure carries more than one ending, place the next one above the first one's updated skyline.
      for (let layer: number = 0; voltas.some(parts => parts.length > layer); layer++) {
        const segments: VF.Volta[] = [];
        let startX: number;
        for (let i: number = 0; i < voltas.length; i++) {
          if (!voltas[i][layer]) {
            continue;
          }
          const shape: BoundingBox = staffLine.Measures[i].PositionAndShape;
          if (segments.length === 0) {
            startX = shape.RelativePosition.x;
          }
          segments.push(voltas[i][layer]);
          if (!voltas[i + 1]?.[layer]) {
            this.placeVoltaSegments(staffLine, segments, startX, shape.RelativePosition.x + shape.Size.width);
            segments.length = 0;
          }
        }
      }
    }
    this.staffLinesWithVoltas.clear();
  }

  private placeVoltaSegments(staffLine: StaffLine, segments: VF.Volta[], startX: number, endX: number): void {
    const skyline: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
    let top: number = skyline.getSkyLineMinForLabel(startX, endX);
    // Instructions in their default position don't reserve skyline space. The bracket still has to clear them.
    for (const box of this.placedWordRepetitionBoxes.get(staffLine) ?? []) {
      if (box.endX > startX && box.startX < endX) {
        top = Math.min(top, box.top);
      }
    }
    // A zero shift draws the line 6 units above the staff. Reserve 0.1 above it and 2 for the hooks and number below.
    const unshiftedTop: number = -6.1;
    const bracketTop: number = Math.min(unshiftedTop + this.rules.VoltaOffset, top - 2);
    for (const segment of segments) {
      segment.setShiftY((bracketTop - unshiftedTop) * unitInPixels);
    }
    skyline.updateSkyLineInRange(startX, endX, bracketTop);
  }

  /** The repetition instruction boxes already placed per staff line, for their mutual collision checks.
   *  (a WeakMap, so that the entries of a previous render's staff lines don't linger) */
  private placedWordRepetitionBoxes: WeakMap<StaffLine, {startX: number, endX: number, top: number}[]> = new WeakMap();

  /**
   * Shifts a repetition instruction (VF.Repetition, e.g. Coda sign or "D.S. al Fine" text) above
   * other objects in its range, e.g. chord symbols, which are calculated before the repetition
   * instructions, or previously placed repetition instructions (see #1689).
   * Shifted instructions reserve their space in the skyline, so that the staffline borders account for them.
   * The horizontal and default vertical position replicate the drawing code
   * in VexFlowPatch/src/staverepetition.js (drawSymbolText() etc).
   * @param measure the (uppermost) measure the repetition instruction was added to
   * @param repetition the VexFlow repetition (stave modifier) to place, created by addWordRepetition()
   */
  protected placeWordRepetitionInSkyline(measure: VexFlowMeasure, repetition: VF.Repetition): void {
    const staffLine: StaffLine = measure.ParentStaffLine;
    if (!repetition || !staffLine) {
      return;
    }
    const type: number = (repetition as any).symbol_type;
    const repetitionTypes: {[key: string]: number} = VF.Repetition.type as any;
    let text: string; // the texts drawn by staverepetition.js drawSymbolText()
    let hasCodaGlyphAfterText: boolean = false; // types that draw a coda glyph after the text
    switch (type) {
      case repetitionTypes.CODA_LEFT:
        text = "Coda";
        hasCodaGlyphAfterText = true;
        break;
      case repetitionTypes.TO_CODA:
        text = "To";
        hasCodaGlyphAfterText = true;
        break;
      case repetitionTypes.DC_AL_CODA:
        text = "D.C. al";
        hasCodaGlyphAfterText = true;
        break;
      case repetitionTypes.DS_AL_CODA:
        text = "D.S. al";
        hasCodaGlyphAfterText = true;
        break;
      case repetitionTypes.DC:
        text = "D.C.";
        break;
      case repetitionTypes.DC_AL_FINE:
        text = "D.C. al Fine";
        break;
      case repetitionTypes.DS:
        text = "D.S.";
        break;
      case repetitionTypes.DS_AL_FINE:
        text = "D.S. al Fine";
        break;
      case repetitionTypes.FINE:
        text = "Fine";
        break;
      default:
        text = ""; // segno/coda glyphs without text
        break;
    }
    // the words of the score, drawn instead of the text and coda glyph (see RepetitionInstruction.Words, addWordRepetition())
    const words: string = (repetition as any).text;
    if (words) {
      text = words;
      hasCodaGlyphAfterText = false;
    }
    const fontHeightUnits: number = 1.6; // staverepetition.js draws the text with a 12pt (16px) font
    let textWidthUnits: number = 0;
    if (text.length > 0 && this.rules.VexFlowTextFontFamily && this.rules.TextMeasurer.computeTextWidthInCssFont) {
      // measure in the CSS font that staverepetition.js draws with, whose family can also be a generic family or a list
      const measureFontSize: number = 20;
      textWidthUnits = this.rules.TextMeasurer.computeTextWidthInCssFont(
        text, `italic bold ${measureFontSize}px ${this.rules.VexFlowTextFontFamily}`) / measureFontSize * fontHeightUnits;
    } else if (text.length > 0) {
      // measure with the same font family string ("times") that staverepetition.js draws with,
      //   so that the measured width matches the drawn width even if the font falls back to another one
      textWidthUnits = this.rules.TextMeasurer.computeTextWidthToHeightRatio(
        text, Fonts.TimesNewRoman, FontStyles.BoldItalic, "times") * fontHeightUnits;
    }
    const glyphWidthUnits: number = 2.4; // coda/segno glyph width (plus the 12px gap after the text for symbol_x)
    const measureStartX: number = measure.PositionAndShape.RelativePosition.x;
    const measureWidth: number = measure.PositionAndShape.Size.width;
    let startX: number;
    let endX: number;
    if (type === repetitionTypes.SEGNO_LEFT) {
      // drawSignoFixed() draws the glyph after the measure's begin instructions (clef, key, time signature):
      //   its x anchor additionally gets the stave's modifier x shift, which is the begin instructions width
      //   at draw time - and that can still change (e.g. shrink by alignment) after this calculation.
      //   So reserve a tolerant range around the begin instructions width.
      startX = measureStartX + measure.beginInstructionsWidth * 0.7;
      endX = measureStartX + measure.beginInstructionsWidth * 1.2 +
        measure.beginInstructionsWidth / unitInPixels + glyphWidthUnits;
    } else if (type === repetitionTypes.CODA_LEFT) {
      // drawn at the start of the measure (plus beginInstructionsWidth, which drawSymbolText uses as pixels)
      startX = measureStartX + measure.beginInstructionsWidth / unitInPixels;
      endX = startX + textWidthUnits + glyphWidthUnits;
    } else {
      // texts at the end of the measure, drawn right-aligned to the measure end
      //   (drawSymbolText: x_shift = -(text width + 12 + vertical_bar_width + 12), text_x = x + x_shift + vertical_bar_width,
      //   and the anchor x is the stave end minus the end barline width/padding, so roughly half a unit before the measure end)
      startX = measureStartX + measureWidth - 0.5 - textWidthUnits - 2.4;
      if (type === repetitionTypes.DC || type === repetitionTypes.DC_AL_FINE || type === repetitionTypes.DS ||
          type === repetitionTypes.DS_AL_FINE || type === repetitionTypes.FINE) {
        // these are additionally shifted to the right (only in the staffline's last measure, see addWordRepetition()),
        //   at most up to the measure's end, see xShiftAsPercentOfStaveWidth in staverepetition.js
        const shift: number = measureWidth * ((repetition as any).xShiftAsPercentOfStaveWidth ?? 0);
        startX += Math.max(0, Math.min(shift, measureStartX + measureWidth - (startX + textWidthUnits)));
      }
      endX = startX + textWidthUnits;
      if (hasCodaGlyphAfterText) {
        endX += glyphWidthUnits;
      }
    }
    // don't add a safety margin to the range: it would unnecessarily stack repetition marks
    //   that have a small gap between them. (the skyline sampling reads slightly beyond the range anyways)
    // clamp to the staffline (e.g. an end instruction of the last measure can be shifted beyond the staffline end)
    startX = Math.max(0, startX);
    endX = Math.min(staffLine.PositionAndShape.Size.width, endX);
    if (!(endX > startX)) {
      return;
    }
    // default drawing band of staverepetition.js, relative to the top staff line:
    //   the text baseline is at getYForTopText(5) + 25 + 5 = 3 units above the top staff line (plus y_shift),
    //   glyphs are anchored similarly, so the drawn objects roughly span [-4.5, -2.5] units
    //   Also on a scaled staff, see Stave.getYForTopTextUnscaled().
    const yShiftUnits: number = ((repetition as any).y_shift ?? 0) / unitInPixels; // -RepetitionSymbolsYOffset, see addWordRepetition
    const defaultTop: number = -4.5 + yShiftUnits;
    const defaultBottom: number = -2.5 + yShiftUnits;
    const skyBottomLineCalculator: SkyBottomLineCalculator = staffLine.SkyBottomLineCalculator;
    let collisionMin: number = skyBottomLineCalculator.getSkyLineMinInRange(startX, endX);
    if (collisionMin === -Infinity || collisionMin === Infinity) {
      collisionMin = 0;
    }
    // repetition instructions in their default position don't reserve skyline space (see below),
    //   so also check against the already placed repetition instructions of this staff line:
    let placedBoxes: {startX: number, endX: number, top: number}[] = this.placedWordRepetitionBoxes.get(staffLine);
    if (!placedBoxes) {
      placedBoxes = [];
      this.placedWordRepetitionBoxes.set(staffLine, placedBoxes);
    }
    for (const box of placedBoxes) {
      if (box.endX > startX && box.startX < endX) {
        collisionMin = Math.min(collisionMin, box.top);
      }
    }
    let collisionShiftUnits: number = 0;
    if (collisionMin < defaultBottom) {
      // something (e.g. a chord symbol or another repetition instruction) protrudes
      //   into the default position -> shift the repetition above it
      collisionShiftUnits = collisionMin - defaultBottom;
      repetition.setShiftY((repetition as any).y_shift + collisionShiftUnits * unitInPixels);
    }
    placedBoxes.push({ startX: startX, endX: endX, top: defaultTop + collisionShiftUnits });
    if (collisionShiftUnits < 0) {
      // only instructions that were shifted upwards reserve their space in the skyline, so that the
      //   staffline borders (and thus the system spacing) account for them. Unshifted instructions stay
      //   in their default band close above the staff, which shouldn't increase the system spacing
      //   (as it also didn't before repetition instructions were placed via the skyline).
      skyBottomLineCalculator.updateSkyLineInRange(startX, endX, defaultTop + collisionShiftUnits);
    }
  }

  protected calculateSkyBottomLines(): void {
    const allStaffLines: StaffLine[] = CollectionUtil.flat(this.musicSystems.map(musicSystem => musicSystem.StaffLines));

    // Lazy rendering: reuse the sky/bottom lines of stable interior systems computed in an
    // earlier growing-prefix batch, and only (re)compute the rest. The skyline pass is the dominant layout
    // cost; on a big score this turns the per-batch O(prefix) re-measure into O(new systems). The FIRST
    // system and the LAST system of the prefix are never cached/reused: empirically their lines change as
    // the prefix grows (first system) or as the last, unstretched system later becomes stretched/interior.
    // Only the geometric skyline path's side effects are replayable for reuse (see
    // SkyBottomLineCalculator.applyGeometricSkylineSideEffectsOnly); the raster path computes everything.
    const lazyCache: boolean = this.rules.LazyConsistentGraphic && this.rules.UseGeometricSkyBottomLineCalculation;
    const staffLinesToCompute: StaffLine[] = lazyCache ? [] : allStaffLines;
    const toCache: { key: string, staffLine: StaffLine }[] = [];
    // The geometric calculation formats every measure, i.e. each vertical measure once per staff, which mostly just repeats
    //   the same format: shared across the stafflines, this record of each vertical measure's last format skips the repeats.
    //   It starts with the formats of formatMeasures(), which the skyline calculation repeats too.
    const lastMeasureFormats: Map<SourceMeasure, IVerticalMeasureFormat> =
      this.formatMeasuresFormats ?? new Map<SourceMeasure, IVerticalMeasureFormat>();
    this.formatMeasuresFormats = undefined;
    if (lazyCache) {
      const lastSystemIndex: number = this.musicSystems.length - 1;
      for (let si: number = 0; si < this.musicSystems.length; si++) {
        const cacheable: boolean = si !== 0 && si !== lastSystemIndex;
        const systemStaffLines: StaffLine[] = this.musicSystems[si].StaffLines;
        for (let li: number = 0; li < systemStaffLines.length; li++) {
          const staffLine: StaffLine = systemStaffLines[li];
          const key: string = this.skyBottomLineCacheKey(staffLine, li);
          const cached: { sky: number[], bottom: number[] } = key ? this.skyBottomLineCache.get(key) : undefined;
          if (cached) {
            // Replay the skyline calc's per-measure side effects (the VexFlow formatter is not idempotent,
            // so skipping them would shift later passes by ~1px), then reuse the verified byte-identical
            // cached lines instead of re-measuring extents (the expensive part).
            staffLine.SkyBottomLineCalculator.applyGeometricSkylineSideEffectsOnly(lastMeasureFormats);
            staffLine.SkyBottomLineCalculator.setLinesDirectly(cached.sky.slice(), cached.bottom.slice());
          } else {
            staffLinesToCompute.push(staffLine);
            if (cacheable && key) {
              toCache.push({ key, staffLine });
            }
          }
        }
      }
    }

    this.computeSkyBottomLinesFor(staffLinesToCompute, lastMeasureFormats);

    for (const entry of toCache) {
      this.skyBottomLineCache.set(entry.key, { sky: entry.staffLine.SkyLine.slice(), bottom: entry.staffLine.BottomLine.slice() });
    }
  }

  /** Compute (not reuse) the sky/bottom lines for the given staff lines: geometric, or the batched /
   *  per-staff-line path. This is the original calculateSkyBottomLines body, extracted so the lazy reuse
   *  path can feed it just the staff lines that actually need computing.
   *  lastMeasureFormats: for the geometric calculation, see SkyBottomLineCalculator.calculateLines(). */
  private computeSkyBottomLinesFor(staffLines: StaffLine[], lastMeasureFormats: Map<SourceMeasure, IVerticalMeasureFormat>): void {
    if (staffLines.length === 0) {
      return;
    }
    if (this.rules.UseGeometricSkyBottomLineCalculation) {
      // geometric calculation doesn't need batching: no canvas allocation or pixel readback (getImageData) is involved
      for (const staffLine of staffLines) {
        staffLine.SkyBottomLineCalculator.calculateLines(lastMeasureFormats);
      }
      return;
    }
    let numMeasures: number = 0; // number of graphical measures that are rendered
    for (const staffline of staffLines) {
      for (const measure of staffline.Measures) {
        if (measure) { // can be undefined and not rendered in multi-measure rest
          numMeasures++;
        }
      }
    }
    if (numMeasures >= this.rules.SkyBottomLineBatchMinMeasures) {
      const calculator: SkyBottomLineBatchCalculator = new SkyBottomLineBatchCalculator(staffLines);
      calculator.calculateLines();
    } else {
      for (const staffLine of staffLines) {
        staffLine.SkyBottomLineCalculator.calculateLines();
      }
    }
  }

  /**
   * Re-adjust the x positioning of expressions. Update the skyline afterwards
   */
  protected calculateExpressionAlignements(): void {
    for (const musicSystem of this.musicSystems) {
      for (const staffLine of musicSystem.StaffLines) {
        try {
          (<VexFlowStaffLine>staffLine).AlignmentManager.alignDynamicExpressions();
          staffLine.AbstractExpressions.forEach(ae => {
            ae.updateSkyBottomLine();
          });
        } catch (e) {
          // TODO still necessary when calculation of expression fails, see calculateDynamicExpressionsForMultiExpression()
          //   see calculateGraphicalContinuousDynamic(), also in MusicSheetCalculator.
        }
      }
    }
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
    return;
  }

  /**
   * Is called if a note is part of a beam.
   * @param graphicalNote
   * @param beam
   * @param openBeams a list of all currently open beams
   */
  protected handleBeam(graphicalNote: GraphicalNote, beam: Beam, openBeams: Beam[]): void {
    (graphicalNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure).handleBeam(graphicalNote, beam);
  }

  protected handleVoiceEntryLyrics(voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry, lyricWords: LyricWord[],
                                   onlyNewVerses: boolean = false): void {
    voiceEntry.LyricsEntries.forEach((key: string, lyricsEntry: LyricsEntry) => {
      if (onlyNewVerses && graphicalStaffEntry.LyricsEntries.some((entry: GraphicalLyricEntry): boolean =>
        entry.LyricsEntry.VerseNumber === lyricsEntry.VerseNumber)) {
        return; // the staff entry has a lyric of this verse already
      }
      const staffScale: number = graphicalStaffEntry.parentMeasure.getStaffScale(this.rules);
      const graphicalLyricEntry: GraphicalLyricEntry = new GraphicalLyricEntry(lyricsEntry,
                                                                               graphicalStaffEntry,
                                                                               this.rules.LyricsHeight * staffScale,
                                                                               this.rules.StaffHeight * staffScale);

      graphicalStaffEntry.LyricsEntries.push(graphicalLyricEntry);

      if (lyricsEntry.Word) {
        const lyricsEntryIndex: number = lyricsEntry.Word.Syllables.indexOf(lyricsEntry);
        let index: number = lyricWords.indexOf(lyricsEntry.Word);
        if (index === -1) {
          lyricWords.push(lyricsEntry.Word);
          index = lyricWords.indexOf(lyricsEntry.Word);
        }

        if (this.graphicalLyricWords.length === 0 || index > this.graphicalLyricWords.length - 1) {
          const graphicalLyricWord: GraphicalLyricWord = new GraphicalLyricWord(lyricsEntry.Word);

          graphicalLyricEntry.ParentLyricWord = graphicalLyricWord;
          graphicalLyricWord.GraphicalLyricsEntries[lyricsEntryIndex] = graphicalLyricEntry;
          this.graphicalLyricWords.push(graphicalLyricWord);
        } else {
          const graphicalLyricWord: GraphicalLyricWord = this.graphicalLyricWords[index];

          graphicalLyricEntry.ParentLyricWord = graphicalLyricWord;
          graphicalLyricWord.GraphicalLyricsEntries[lyricsEntryIndex] = graphicalLyricEntry;

          if (graphicalLyricWord.isFilled()) {
            lyricWords.splice(index, 1);
            this.graphicalLyricWords.splice(this.graphicalLyricWords.indexOf(graphicalLyricWord), 1);
          }
        }
      }
    });
  }

  protected handleVoiceEntryOrnaments(ornamentContainer: OrnamentContainer, voiceEntry: VoiceEntry, graphicalStaffEntry: GraphicalStaffEntry): void {
    return;
  }

  /**
   * Add articulations to the given vexflow staff entry.
   * @param articulations
   * @param voiceEntry
   * @param graphicalStaffEntry
   */
  protected handleVoiceEntryArticulations(articulations: Articulation[],
                                          voiceEntry: VoiceEntry, staffEntry: GraphicalStaffEntry): void {
    // uncomment this when implementing:
    // let vfse: VexFlowStaffEntry = (graphicalStaffEntry as VexFlowStaffEntry);

    return;
  }

  /**
   * Add technical instructions to the given vexflow staff entry.
   * @param technicalInstructions
   * @param voiceEntry
   * @param staffEntry
   */
  protected handleVoiceEntryTechnicalInstructions(technicalInstructions: TechnicalInstruction[],
                                                  voiceEntry: VoiceEntry, staffEntry: GraphicalStaffEntry): void {
    // uncomment this when implementing:
    // let vfse: VexFlowStaffEntry = (graphicalStaffEntry as VexFlowStaffEntry);
    return;
  }

  /**
   * Is called if a note is part of a tuplet.
   * @param graphicalNote
   * @param tuplet
   * @param openTuplets a list of all currently open tuplets
   */
  protected handleTuplet(graphicalNote: GraphicalNote, tuplet: Tuplet, openTuplets: Tuplet[]): void {
    (graphicalNote.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure).handleTuplet(graphicalNote, tuplet);
  }

  /**
   * Find the Index of the item of the array of all VexFlow Slurs that holds a specified slur
   * @param gSlurs
   * @param slur
   */
  public findIndexGraphicalSlurFromSlur(gSlurs: GraphicalSlur[], slur: Slur): number {
    for (let slurIndex: number = 0; slurIndex < gSlurs.length; slurIndex++) {
      if (gSlurs[slurIndex].slur === slur) {
        return slurIndex;
      }
    }
    return -1;
  }
  public indexOfGraphicalGlissFromGliss(gGlissandi: GraphicalGlissando[], glissando: Glissando): number {
    for (let glissIndex: number = 0; glissIndex < gGlissandi.length; glissIndex++) {
      if (gGlissandi[glissIndex].Glissando === glissando) {
        return glissIndex;
      }
    }
    return -1;
  }
  /* VexFlow Version - for later use
  public findIndexVFSlurFromSlur(vfSlurs: VexFlowSlur[], slur: Slur): number {
        for (let slurIndex: number = 0; slurIndex < vfSlurs.length; slurIndex++) {
            if (vfSlurs[slurIndex].vfSlur === slur) {
                return slurIndex;
            }
        }
  }
  */

  // Generate all Graphical Slurs and attach them to the staffline
  /** Returns whether a repeat sign replaces the note's graphical measure. */
  private measureRepeatHidesNote(note: Note): boolean {
    const parentMeasure: GraphicalMeasure = this.rules.GNote(note)?.parentVoiceEntry?.parentStaffEntry?.parentMeasure;
    return parentMeasure?.NotesAreAbbreviated === true;
  }

  /** Whether the note belongs to a hidden voice of a shown instrument (Voice.isHiddenInShownInstrument()), which isn't drawn:
   *  then neither is a slur or glissando from or to it. */
  private isInHiddenVoice(note: Note): boolean {
    return note?.ParentVoiceEntry?.ParentVoice?.isHiddenInShownInstrument() === true;
  }

  protected calculateSlurs(): void {
    const openSlursDict: { [staffId: number]: GraphicalSlur[] } = {};
    for (const graphicalMeasure of this.graphicalMusicSheet.MeasureList[0]) { //let i: number = 0; i < this.graphicalMusicSheet.MeasureList[0].length; i++) {
      openSlursDict[graphicalMeasure.ParentStaff.idInMusicSheet] = [];
    }

    /* VexFlow Version - for later use
    // Generate an empty dictonary to index an array of VexFlowSlur classes
    const vfOpenSlursDict: { [staffId: number]: VexFlowSlur[]; } = {}; //VexFlowSlur[]; } = {};
    // use first SourceMeasure to get all graphical measures to know how many staves are currently visible in this musicsheet
    // foreach stave: create an empty array. It can later hold open slurs.
    // Measure how many staves are visible and reserve space for them.
    for (const graphicalMeasure of this.graphicalMusicSheet.MeasureList[0]) { //let i: number = 0; i < this.graphicalMusicSheet.MeasureList[0].length; i++) {
        vfOpenSlursDict[graphicalMeasure.ParentStaff.idInMusicSheet] = [];
    }
    */

    for (const musicSystem of this.musicSystems) {
        for (const staffLine of musicSystem.StaffLines) {
          // if a graphical slur reaches out of the last musicsystem, we have to create another graphical slur reaching into this musicsystem
          // (one slur needs 2 graphical slurs)
          const openGraphicalSlurs: GraphicalSlur[] = openSlursDict[staffLine.ParentStaff.idInMusicSheet];
          for (let slurIndex: number = 0; slurIndex < openGraphicalSlurs.length; slurIndex++) {
            const oldGSlur: GraphicalSlur = openGraphicalSlurs[slurIndex];
            const newGSlur: GraphicalSlur = new GraphicalSlur(oldGSlur.slur, this.rules); //Graphicalslur.createFromSlur(oldSlur);
            staffLine.addSlurToStaffline(newGSlur); // every VFSlur is added to the array in the VFStaffline!
            openGraphicalSlurs[slurIndex] = newGSlur;
          }

          /* VexFlow Version - for later use
          const vfOpenSlurs: VexFlowSlur[] = vfOpenSlursDict[staffLine.ParentStaff.idInMusicSheet];
          const vfStaffLine: VexFlowStaffLine = <VexFlowStaffLine> staffLine;
          for (let slurIndex: number = 0; slurIndex < vfOpenSlurs.length; slurIndex++) {
              const oldVFSlur: VexFlowSlur = vfOpenSlurs[slurIndex];
              const newVFSlur: VexFlowSlur = VexFlowSlur.createFromVexflowSlur(oldVFSlur);
              newVFSlur.vfStartNote = undefined;
              vfStaffLine.addVFSlurToVFStaffline(newVFSlur); // every VFSlur is added to the array in the VFStaffline!
              vfOpenSlurs[slurIndex] = newVFSlur;
          }
          */

          // add reference of slur array to the VexFlowStaffline class
          for (const graphicalMeasure of staffLine.Measures) {
            for (const graphicalStaffEntry of graphicalMeasure.staffEntries) {
              // loop over "normal" notes (= no gracenotes)
              for (const graphicalVoiceEntry of graphicalStaffEntry.graphicalVoiceEntries) {
                for (const graphicalNote of graphicalVoiceEntry.notes) {
                  for (const slur of graphicalNote.sourceNote.NoteSlurs) {
                    // extra check for some MusicSheets that have openSlurs (because only the first Page is available -> Recordare files)
                    if (!slur.StartNote || (!slur.EndNote && !slur.HasUnattachedEnd)) {
                      continue;
                    }
                    if (!slur.EndNote && graphicalMeasure.staffEntries[graphicalMeasure.staffEntries.length - 1] !== graphicalStaffEntry) {
                      // a slur without end note is only drawn to the barline from the measure's last note (see Slur.HasUnattachedEnd):
                      //   from an earlier note, where it ended is unknown, and it would be drawn over the rest of the measure
                      continue;
                    }
                    // Hidden endpoints must not contribute a slur curve to the skyline.
                    if (this.measureRepeatHidesNote(slur.StartNote) && this.measureRepeatHidesNote(slur.EndNote)) {
                      continue;
                    }
                    if (this.isInHiddenVoice(slur.StartNote) || this.isInHiddenVoice(slur.EndNote)) {
                      continue;
                    }
                    // add new VexFlowSlur to List
                    if (slur.StartNote === graphicalNote.sourceNote) {
                      // TODO the following seems to have been intended to prevent unnecessary slurs that overlap ties,
                      //   but it simply leads to correct slurs being left out where the tie end note is the slur start note.
                      //   visual regression tests simply show valid slurs being left out in 4 samples.
                      // if (graphicalNote.sourceNote.NoteTie) {
                      //   if (graphicalNote.parentVoiceEntry.parentStaffEntry.getAbsoluteTimestamp() !==
                      //     graphicalNote.sourceNote.NoteTie.StartNote.getAbsoluteTimestamp()) {
                      //     break;
                      //   }
                      // }

                      // Add a Graphical Slur to the staffline, if the recent note is the Startnote of a slur
                      const gSlur: GraphicalSlur = new GraphicalSlur(slur, this.rules);
                      staffLine.addSlurToStaffline(gSlur);
                      if (slur.isCrossed()) {
                        // A cross-staff slur (e.g. left hand to right hand) ends on a different staff, so it
                        // would never be closed by the per-staff open/close mechanism below - which would leave
                        // it open and spawn phantom continuation slurs on every following staffline. Keep it out
                        // of openGraphicalSlurs; its curve is calculated separately at draw time (spanning both
                        // stafflines). It still needs a staffEntry for GraphicalSlur.Compare's sorting.
                        gSlur.staffEntries = [graphicalStaffEntry];
                      } else {
                        openGraphicalSlurs.push(gSlur);
                      }

                      /* VexFlow Version - for later use
                      const vfSlur: VexFlowSlur = new VexFlowSlur(slur);
                      vfOpenSlurs.push(vfSlur); //add open... adding / removing is JUST DONE in the open... array
                      vfSlur.vfStartNote = (graphicalVoiceEntry as VexFlowVoiceEntry).vfStaveNote;
                      vfStaffLine.addVFSlurToVFStaffline(vfSlur); // every VFSlur is added to the array in the VFStaffline!
                      */
                    }
                    if (slur.EndNote === graphicalNote.sourceNote) {
                      // Remove the Graphical Slur from the staffline if the note is the Endnote of a slur
                      const index: number = this.findIndexGraphicalSlurFromSlur(openGraphicalSlurs, slur);
                      if (index >= 0) {
                        // save Voice Entry in VFSlur and then remove it from array of open VFSlurs
                        const gSlur: GraphicalSlur = openGraphicalSlurs[index];
                        if (gSlur.staffEntries.indexOf(graphicalStaffEntry) === -1) {
                          gSlur.staffEntries.push(graphicalStaffEntry);
                        }

                        openGraphicalSlurs.splice(index, 1);
                      }

                      /* VexFlow Version - for later use
                      const vfIndex: number = this.findIndexVFSlurFromSlur(vfOpenSlurs, slur);
                      if (vfIndex !== undefined) {
                          // save Voice Entry in VFSlur and then remove it from array of open VFSlurs
                          const vfSlur: VexFlowSlur = vfOpenSlurs[vfIndex];
                          vfSlur.vfEndNote = (graphicalVoiceEntry as VexFlowVoiceEntry).vfStaveNote;
                          vfSlur.createVexFlowCurve();
                          vfOpenSlurs.splice(vfIndex, 1);
                      }
                      */
                    }
                  }
                }
              }

              //add the present Staffentry to all open slurs that don't contain this Staffentry already
              for (const gSlur of openGraphicalSlurs) {
                if (gSlur.staffEntries.indexOf(graphicalStaffEntry) === -1) {
                  gSlur.staffEntries.push(graphicalStaffEntry);
                }
              }
            } // loop over StaffEntries

            // a slur without end note, drawn from the measure's last note to the barline, ends here (see Slur.HasUnattachedEnd)
            for (let slurIndex: number = openGraphicalSlurs.length - 1; slurIndex >= 0; slurIndex--) {
              if (!openGraphicalSlurs[slurIndex].slur.EndNote) {
                openGraphicalSlurs.splice(slurIndex, 1);
              }
            }
          } // loop over Measures

          // a slur carried over into this staffline that got no staff entry has nothing on this staff in this system to
          //   draw a curve along (e.g. a measure of only grace notes on another staff, split off to break the system):
          //   it is only drawn in the other systems, and stays open for the next one.
          for (const gSlur of openGraphicalSlurs) {
            if (gSlur.staffEntries.length === 0) {
              staffLine.GraphicalSlurs.splice(staffLine.GraphicalSlurs.indexOf(gSlur), 1);
            }
          }
        } // loop over StaffLines

        // Attach vfSlur array to the vfStaffline to be drawn
        //vfStaffLine.SlursInVFStaffLine = vfSlurs;
      } // loop over MusicSystems

    // order slurs that were saved to the Staffline
    for (const musicSystem of this.musicSystems) {
      for (const staffLine of musicSystem.StaffLines) {
        // Sort all gSlurs in the staffline using the Compare function in class GraphicalSlurSorter
        const sortedGSlurs: GraphicalSlur[] = staffLine.GraphicalSlurs.sort(GraphicalSlur.Compare);
        for (const gSlur of sortedGSlurs) {
            // crossed slurs will be handled later:
            if (gSlur.slur.isCrossed()) {
                continue;
            }
            gSlur.calculateCurve(this.rules);
        }
      }
    }
  }

  public calculateGlissandi(): void {
    const openGlissDict: { [staffId: number]: GraphicalGlissando[] } = {};
    for (const graphicalMeasure of this.graphicalMusicSheet.MeasureList[0]) { //let i: number = 0; i < this.graphicalMusicSheet.MeasureList[0].length; i++) {
      openGlissDict[graphicalMeasure.ParentStaff.idInMusicSheet] = [];
    }

    for (const musicSystem of this.musicSystems) {
        for (const staffLine of musicSystem.StaffLines) {
          // if a glissando reaches out of the last musicsystem, we have to create another glissando reaching into this musicsystem
          // (one gliss needs 2 graphical gliss)
          // const isTab: boolean = staffLine.ParentStaff.isTab;
          const openGlissandi: GraphicalGlissando[] = openGlissDict[staffLine.ParentStaff.idInMusicSheet];
          for (let glissIndex: number = 0; glissIndex < openGlissandi.length; glissIndex++) {
            const oldGliss: GraphicalGlissando = openGlissandi[glissIndex];
            const newGliss: GraphicalGlissando = new VexFlowGlissando(oldGliss.Glissando);
            staffLine.addGlissandoToStaffline(newGliss);
            openGlissandi[glissIndex] = newGliss;
          }

          // add reference of gliss array to the VexFlowStaffline class
          for (const graphicalMeasure of staffLine.Measures) {
            for (const graphicalStaffEntry of graphicalMeasure.staffEntries) {
              // loop over "normal" notes (= no gracenotes)
              for (const graphicalVoiceEntry of graphicalStaffEntry.graphicalVoiceEntries) {
                for (const graphicalNote of graphicalVoiceEntry.notes) {
                  // Remove the glissandi that end on this note from the open ones. A note that ends a glissando and
                  //   starts the next one only has the next one as NoteGlissando.
                  for (let index: number = openGlissandi.length - 1; index >= 0; index--) {
                    const gGliss: GraphicalGlissando = openGlissandi[index];
                    if (gGliss.Glissando.EndNote === graphicalNote.sourceNote) {
                      // save Voice Entry in gliss and then remove it from array of open glissandi
                      if (gGliss.staffEntries.indexOf(graphicalStaffEntry) === -1) {
                        gGliss.staffEntries.push(graphicalStaffEntry);
                      }
                      openGlissandi.splice(index, 1);
                    }
                  }
                  const gliss: Glissando = graphicalNote.sourceNote.NoteGlissando;
                  // extra check for some MusicSheets that have openSlurs (because only the first Page is available -> Recordare files)
                  if (!gliss?.EndNote || !gliss?.StartNote) {
                    continue;
                  }
                  // Hidden endpoints must not contribute a glissando to the staff line.
                  if (this.measureRepeatHidesNote(gliss.StartNote) && this.measureRepeatHidesNote(gliss.EndNote)) {
                    continue;
                  }
                  if (this.isInHiddenVoice(gliss.StartNote) || this.isInHiddenVoice(gliss.EndNote)) {
                    continue;
                  }
                  // add new VexFlowGlissando to List
                  if (gliss.StartNote === graphicalNote.sourceNote) {
                    // Add a Graphical Glissando to the staffline, if the recent note is the Startnote of a slur
                    const gGliss: GraphicalGlissando = new VexFlowGlissando(gliss);
                    openGlissandi.push(gGliss);
                    //gGliss.staffEntries.push(graphicalStaffEntry);
                    staffLine.addGlissandoToStaffline(gGliss);
                  }
                }
              }

              // probably unnecessary, as a gliss only has 2 staffentries
              //add the present Staffentry to all open slurs that don't contain this Staffentry already
              for (const gGliss of openGlissandi) {
                if (gGliss.staffEntries.indexOf(graphicalStaffEntry) === -1) {
                  gGliss.staffEntries.push(graphicalStaffEntry);
                }
              }
            } // loop over StaffEntries
          } // loop over Measures

          // like for slurs (see calculateSlurs()): a glissando carried over into this staffline that got no staff entry has
          //   nothing on this staff in this system to draw a line to. It stays open for the next system.
          for (const gGliss of openGlissandi) {
            if (gGliss.staffEntries.length === 0) {
              staffLine.GraphicalGlissandi.splice(staffLine.GraphicalGlissandi.indexOf(gGliss), 1);
            }
          }
        } // loop over StaffLines
      } // loop over MusicSystems

      for (const musicSystem of this.musicSystems) {
        for (const staffLine of musicSystem.StaffLines) {
        // order glissandi that were saved to the Staffline
        // TODO? Sort all gSlurs in the staffline using the Compare function in class GraphicalSlurSorter
        //const sortedGSlurs: GraphicalSlur[] = staffLine.GraphicalSlurs.sort(GraphicalSlur.Compare);
        for (const gGliss of staffLine.GraphicalGlissandi) {
          const isTab: boolean = staffLine.ParentStaff.isTab;
          if (isTab) {
            const startNote: TabNote = <TabNote> gGliss.Glissando.StartNote;
            const endNote: TabNote = <TabNote> gGliss.Glissando.EndNote;
            const vfStartNote: VexFlowGraphicalNote = gGliss.staffEntries[0].findGraphicalNoteFromNote(startNote) as VexFlowGraphicalNote;
            const vfEndNote: VexFlowGraphicalNote =
                CollectionUtil.getLastElement(gGliss.staffEntries).findGraphicalNoteFromNote(endNote) as VexFlowGraphicalNote;
            if (!vfStartNote && !vfEndNote) {
              continue; // otherwise causes Vexflow error. continue, not return: that would skip all following slides
            }

            let slideDirection: number = 1;
            if (startNote.DisplayedFretNumber > endNote.DisplayedFretNumber) {
              slideDirection = -1;
            }
            let first_indices: number[] = undefined;
            let last_indices: number[] = undefined;
            let startStemmableNote: VF.StemmableNote  = undefined;
            if (vfStartNote && vfStartNote.vfnote && vfStartNote.vfnote.length >= 2) {
              startStemmableNote = vfStartNote.vfnote[0]; // otherwise needs to be undefined in TabSlide constructor!
              first_indices = [vfStartNote.vfnote[1]];
            }
            let endStemmableNote: VF.StemmableNote  = undefined;
            if (vfEndNote && vfEndNote.vfnote && vfEndNote.vfnote.length >= 2) {
              endStemmableNote = vfEndNote.vfnote[0];
              last_indices = [vfEndNote.vfnote[1]];
            }
            const vfTie: VF.TabSlide = new VF.TabSlide(
              {
                first_indices: first_indices,
                first_note: startStemmableNote,
                last_indices: last_indices,
                last_note: endStemmableNote,
              },
              slideDirection
            );
            (vfTie as any).render_options.line_dash = gGliss.Glissando.LineType === "dashed" ? this.rules.TabSlideLineDashDashed :
              gGliss.Glissando.LineType === "dotted" ? this.rules.TabSlideLineDashDotted : undefined;
            VexFlowConverter.setVexFlowTextFontFamily((vfTie as any).font, this.rules);
            if (!startStemmableNote) {
              // the part of a slide continued from the previous system: only the part in the first system gets the label "sl.",
              //   like a hammer-on or pull-off (see layoutGraphicalTie()). The Vexflow TabSlide labels each part.
              (vfTie as any).text = undefined;
            }

            const startMeasure: VexFlowMeasure = (vfStartNote?.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure);
            if (startMeasure) {
              startMeasure.vfTies.push(vfTie);
              (gGliss as VexFlowGlissando).vfTie = vfTie;
            }
            const endMeasure: VexFlowMeasure = (vfEndNote?.parentVoiceEntry.parentStaffEntry.parentMeasure as VexFlowMeasure);
            if (endMeasure) {
              endMeasure.vfTies.push(vfTie);
              (gGliss as VexFlowGlissando).vfTie = vfTie;
            }
          } else {
            //gGliss.calculateLine(this.rules);
          }
        }
      }
    }
  }
}
