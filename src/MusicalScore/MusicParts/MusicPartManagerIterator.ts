import {Fraction} from "../../Common/DataObjects/Fraction";
import {Repetition, RepetitionEndingPart} from "../MusicSource/Repetition";
import {DynamicsContainer} from "../VoiceData/HelperObjects/DynamicsContainer";
import {MappingSourceMusicPart} from "../MusicSource/MappingSourceMusicPart";
import {SourceMeasure} from "../VoiceData/SourceMeasure";
import {VoiceEntry} from "../VoiceData/VoiceEntry";
import {Instrument} from "../Instrument";
import {VerticalSourceStaffEntryContainer} from "../VoiceData/VerticalSourceStaffEntryContainer";
import {RhythmInstruction} from "../VoiceData/Instructions/RhythmInstruction";
import {AbstractNotationInstruction} from "../VoiceData/Instructions/AbstractNotationInstruction";
import {AlignmentType, RepetitionInstruction, RepetitionInstructionEnum} from "../VoiceData/Instructions/RepetitionInstruction";
import {ContinuousDynamicExpression} from "../VoiceData/Expressions/ContinuousExpressions/ContinuousDynamicExpression";
import {InstantaneousDynamicExpression} from "../VoiceData/Expressions/InstantaneousDynamicExpression";
import {MultiTempoExpression} from "../VoiceData/Expressions/MultiTempoExpression";
import {AbstractExpression} from "../VoiceData/Expressions/AbstractExpression";
import { log } from "../../Common/Logging";
import {MusicSheet} from "../MusicSheet";
import {NoteHeadShape} from "../VoiceData/Notehead";
import {PlaybackSettings} from "../../Common/DataObjects/PlaybackSettings";
import {Note} from "../VoiceData/Note";
import { CollectionUtil } from "../../Util/CollectionUtil";

export class MusicPartManagerIterator {
    constructor(musicSheet: MusicSheet, startTimestamp?: Fraction, endTimestamp?: Fraction) {
        try {
            this.frontReached = true;
            this.musicSheet = musicSheet;
            this.currentBpm = musicSheet.userStartTempoInBPM;
            this.currentVoiceEntries = undefined;
            this.frontReached = false;
            for (const rep of this.musicSheet.Repetitions) {
                this.setRepetitionIterationCount(rep, 1);
            }
            for (let i: number = 0; i < musicSheet.getCompleteNumberOfStaves(); i++) {
                this.ActiveDynamicExpressions.push(undefined);
            }

            this.currentMeasure = this.musicSheet.SourceMeasures[0];
            if (!startTimestamp) {
                startTimestamp = new Fraction();
            }

            do {
                this.moveToNext();
            } while ((!this.currentVoiceEntries || this.currentTimeStamp.lt(startTimestamp)) && !this.endReached);
            this.setChangingExpressionsToActiveOnes();
        } catch (err) {
            log.info("MusicPartManagerIterator: " + err);
        }

    }

    /** Sets the dynamics and the tempo that change at the current position to the active ones,
     *  as for the start position of a new iterator: there, all active expressions are new.
     */
    private setChangingExpressionsToActiveOnes(): void {
        this.currentDynamicChangingExpressions.length = 0;
        for (let staffIndex: number = 0; staffIndex < this.activeDynamicExpressions.length; staffIndex++) {
            if (this.activeDynamicExpressions[staffIndex]) {
                if (this.activeDynamicExpressions[staffIndex] instanceof ContinuousDynamicExpression) {
                    const continuousDynamic: ContinuousDynamicExpression =
                        <ContinuousDynamicExpression>this.activeDynamicExpressions[staffIndex];
                    this.currentDynamicChangingExpressions.push(new DynamicsContainer(continuousDynamic, staffIndex));
                } else {
                    const instantaneousDynamic: InstantaneousDynamicExpression =
                        <InstantaneousDynamicExpression>this.activeDynamicExpressions[staffIndex];
                    this.currentDynamicChangingExpressions.push(new DynamicsContainer(instantaneousDynamic, staffIndex));
                }
            }
        }
        this.currentTempoChangingExpression = this.activeTempoExpression;
    }
    public backJumpOccurred: boolean;
    public forwardJumpOccurred: boolean;
    private musicSheet: MusicSheet;
    private currentMappingPart: MappingSourceMusicPart;
    private currentMeasure: SourceMeasure;
    private currentMeasureIndex: number = 0;
    private currentPartIndex: number = 0;
    private currentVoiceEntryIndex: number = -1;
    private currentDynamicEntryIndex: number = 0;
    private currentTempoEntryIndex: number = 0;
    private currentVoiceEntries: VoiceEntry[];
    private currentDynamicChangingExpressions: DynamicsContainer[] = [];
    private currentTempoChangingExpression: MultiTempoExpression;
    // FIXME: replace these two with a real Dictionary!
    private repetitionIterationCountDictKeys: Repetition[] = [];
    private repetitionIterationCountDictValues: number[] = [];
    private currentRepetition: Repetition = undefined;
    private endReached: boolean = false;
    private frontReached: boolean = false;
    public currentTimeStamp: Fraction = new Fraction(0, 1);
    private currentEnrolledMeasureTimestamp: Fraction = new Fraction(0, 1);
    private currentRelativeInMeasureTimestamp: Fraction = new Fraction(0, 1);
    private currentVerticalContainerInMeasureTimestamp: Fraction = new Fraction(0, 1);
    private jumpResponsibleRepetition: Repetition = undefined;
    /** The D.C. or D.S. repetition whose measures are played again after its jump back,
     *  until it jumps forward (to its coda, its last ending or the end) or its measures are passed.
     *  Repeats are not taken again in these measures. */
    private replayedRepetitionFromWords: Repetition = undefined;
    private currentBpm: number;
    private activeDynamicExpressions: AbstractExpression[] = [];
    private activeTempoExpression: MultiTempoExpression;
    public SkipInvisibleNotes: boolean = true;

    public get EndReached(): boolean {
        return this.endReached;
    }
    public get FrontReached(): boolean {
        return this.frontReached;
    }
    public get CurrentMeasure(): SourceMeasure {
        return this.currentMeasure;
    }
    public get CurrentRepetition(): Repetition {
        return this.currentRepetition;
    }
    public get CurrentRepetitionIteration(): number {
        if (this.CurrentRepetition) {
            return this.getRepetitionIterationCount(this.CurrentRepetition);
        }
        return 0;
    }
    public get CurrentJumpResponsibleRepetitionIterationBeforeJump(): number {
        if (this.jumpResponsibleRepetition) {
            return this.getRepetitionIterationCount(this.jumpResponsibleRepetition) - 1;
        }
        return 0;
    }
    /** The tempo at the current position in quarter notes per minute: a `<sound tempo>`, or else the tempo instruction's,
     *  e.g. 60 for a metronome mark half = 30 (see InstantaneousTempoExpression.TempoInQuarterNotesPerMinute).
     */
    public get CurrentBpm(): number {
        return this.currentBpm;
    }
    public set CurrentBpm(value: number) {
        this.currentBpm = value;
    }
    public get CurrentVoiceEntries(): VoiceEntry[] {
        return this.currentVoiceEntries;
    }
    public get CurrentMeasureIndex(): number {
        return this.currentMeasureIndex;
    }
    public get CurrentEnrolledTimestamp(): Fraction {
        return Fraction.plus(this.currentEnrolledMeasureTimestamp, this.currentVerticalContainerInMeasureTimestamp);
    }
    public get CurrentSourceTimestamp(): Fraction {
        return this.currentTimeStamp;
    }
    public get CurrentRelativeInMeasureTimestamp(): Fraction {
        return this.currentRelativeInMeasureTimestamp;
    }
    public get JumpOccurred(): boolean {
        return this.backJumpOccurred || this.forwardJumpOccurred;
    }
    public get ActiveTempoExpression(): MultiTempoExpression {
        return this.activeTempoExpression;
    }
    public get ActiveDynamicExpressions(): AbstractExpression[] {
        return this.activeDynamicExpressions;
    }
    public get CurrentTempoChangingExpression(): MultiTempoExpression {
        return this.currentTempoChangingExpression;
    }
    public get JumpResponsibleRepetition(): Repetition {
        return this.jumpResponsibleRepetition;
    }

    /**
     * Creates a clone of this iterator which has the same actual position.
     * Without a startTimeStamp, the clone walks to this iterator's enrolled timestamp, so it is in the same pass of a repeat
     * (e.g. the second one); with a startTimeStamp (a source timestamp), it stops at the first position at or after it.
     */
    public clone(startTimeStamp: Fraction = undefined, endTimeStamp: Fraction = undefined): MusicPartManagerIterator {
        let ret: MusicPartManagerIterator;
        if (startTimeStamp) {
            ret = new MusicPartManagerIterator(this.musicSheet, startTimeStamp, endTimeStamp);
        } else {
            ret = new MusicPartManagerIterator(this.musicSheet, undefined, endTimeStamp);
            const enrolledTimestamp: Fraction = this.CurrentEnrolledTimestamp;
            if (ret.CurrentEnrolledTimestamp.lt(enrolledTimestamp)) {
                // walk like the constructor does, but to the enrolled (played) timestamp instead of the source timestamp
                do {
                    ret.moveToNext();
                } while ((!ret.currentVoiceEntries || ret.CurrentEnrolledTimestamp.lt(enrolledTimestamp)) && !ret.endReached);
                ret.setChangingExpressionsToActiveOnes();
            }
        }
        ret.currentVoiceEntryIndex = this.currentVoiceEntryIndex;
        ret.currentMappingPart = this.currentMappingPart;
        ret.currentPartIndex = this.currentPartIndex;
        ret.currentVoiceEntries = this.currentVoiceEntries?.slice() ?? undefined;
        // without slice() this is a shallow copy that shares data with the cloned iterator, so one can overwrite the other e.g. on next(). see #1674
        ret.endReached = this.endReached;
        ret.frontReached = this.frontReached;
        // alternative method to set currentTimeStamp? may not fully affect current iterator position
        // ret.currentTimeStamp = this.currentTimeStamp;
        return ret;
    }

    /**
     * Returns the visible voice entries for the provided instrument of the current iterator position.
     * @param instrument
     * Returns: A List of voiceEntries. If there are no entries the List has a Count of 0 (it does not return null).
     */
    public CurrentVisibleVoiceEntries(instrument?: Instrument): VoiceEntry[] {
        const voiceEntries: VoiceEntry[] = [];
        if (!this.currentVoiceEntries) {
            return voiceEntries;
        }
        if (instrument) {
            for (const entry of this.currentVoiceEntries) {
                if (entry.ParentVoice.Parent.IdString === instrument.IdString) {
                    this.getVisibleEntries(entry, voiceEntries);
                }
            }
            return voiceEntries;
        }
        for (const entry of this.currentVoiceEntries) {
            this.getVisibleEntries(entry, voiceEntries);
        }
        return voiceEntries;
    }

    /**
     * Returns the audible voice entries for the provided instrument of the current iterator position.
     * @param instrument
     * Returns: A List of voiceEntries. If there are no entries the List has a Count of 0 (it does not return null).
     */
    public CurrentAudibleVoiceEntries(instrument?: Instrument): VoiceEntry[] {
        const voiceEntries: VoiceEntry[] = [];
        if (this.currentVoiceEntries) {
            if (instrument) {
                for (const entry of this.currentVoiceEntries) {
                    if (entry.ParentVoice.Parent.IdString === instrument.IdString) {
                        this.getAudibleEntries(entry, voiceEntries);
                    }
                }
            } else {
                for (const entry of this.currentVoiceEntries) {
                    this.getAudibleEntries(entry, voiceEntries);
                }
            }
        }
        return voiceEntries;
    }

    /**
     * Returns the audible dynamics of the current iterator position.
     * Returns: A List of Dynamics. If there are no entries the List has a Count of 0 (it does not return null).
     */
    public getCurrentDynamicChangingExpressions(): DynamicsContainer[] {
        return this.currentDynamicChangingExpressions;
    }

    /**
     * Returns the score following voice entries for the provided instrument of the current iterator position.
     * @param instrument
     * Returns: A List of voiceEntries. If there are no entries the List has a Count of 0
     * (it does not return null).
     */
    public CurrentScoreFollowingVoiceEntries(instrument?: Instrument): VoiceEntry[] {
        const voiceEntries: VoiceEntry[] = [];
        if (!this.currentVoiceEntries) {
            return voiceEntries;
        }
        if (instrument) {
            for (const entry of this.currentVoiceEntries) {
                if (entry.ParentVoice.Parent.IdString === instrument.IdString) {
                    this.getScoreFollowingEntries(entry, voiceEntries);
                }
            }
        } else {
            for (const entry of this.currentVoiceEntries) {
                this.getScoreFollowingEntries(entry, voiceEntries);
            }
        }
        return voiceEntries;
    }
    public currentPlaybackSettings(): PlaybackSettings {
       return this.musicSheet.SheetPlaybackSetting;
    }

    // move to previous
    public moveToPrevious(): void {
        // this.forwardJumpOccurred = this.backJumpOccurred = false;
        if (this.frontReached) {
            return;
        }
        if (this.currentVoiceEntries) {
            this.currentVoiceEntries = [];
        }
        this.recursiveMoveBack();
        this.updateCurrentBpm();
    }

    public moveToPreviousVisibleVoiceEntry(notesOnly: boolean): void {
        while (!this.frontReached) {
            this.moveToPrevious();
            if (this.checkEntries(notesOnly)) {
                return;
            }
        }
    }

    public moveToNext(): void {
        this.forwardJumpOccurred = this.backJumpOccurred = false;
        if (this.endReached) { return; }
        if (this.frontReached) {
            this.frontReached = false;
            this.currentVoiceEntryIndex = -1;
        }
        if (this.currentVoiceEntries) {
            this.currentVoiceEntries.length = 0;
        }
        this.recursiveMove();
        if (!this.currentMeasure) {
            this.currentTimeStamp = new Fraction(99999, 1);
            this.currentMeasure = CollectionUtil.getLastElement(this.musicSheet.SourceMeasures);
        }

        this.updateCurrentBpm();
    }

    private updateCurrentBpm(): void {
        if (this.musicSheet.IgnoreTempoInstructions) {
            return;
        }
        const expression: MultiTempoExpression = this.CurrentTempoChangingExpression;
        if (!expression) {
            this.currentBpm = this.musicSheet.userStartTempoInBPM;
        } else if (expression.ContinuousTempo !== undefined && this.currentMeasure.Rules.UseInterpolatedTempoForAccelerandoEtc) {
            const interpolatedBpm: number = expression.ContinuousTempo.getInterpolatedTempo(this.CurrentSourceTimestamp);
            if (interpolatedBpm > 0) {
                this.currentBpm = interpolatedBpm;
            }
        } else if (expression.PlaybackTempoInBpm || expression.InstantaneousTempo?.TempoInBpm) {
            this.currentBpm = expression.PlaybackTempoInBpm ?? expression.InstantaneousTempo.TempoInQuarterNotesPerMinute;
        } else if (expression.ContinuousTempo?.StartTempo > 0) {
            // Without interpolation, restore the baseline instead of retaining the BPM from a later position.
            this.currentBpm = expression.ContinuousTempo.StartTempo;
        }
    }
    public moveToNextVisibleVoiceEntry(notesOnly: boolean): void {
        while (!this.endReached) {
            this.moveToNext();
            if (this.checkEntries(notesOnly)) { return; }
        }
    }
    private resetRepetitionIterationCount(repetition: Repetition): number {
        this.setRepetitionIterationCount(repetition, 1);
        return 1;
    }
    private incrementRepetitionIterationCount(repetition: Repetition): number {
        if (this.repetitionIterationCountDictKeys.indexOf(repetition) === -1) {
            return this.setRepetitionIterationCount(repetition, 1);
        } else {
            return this.setRepetitionIterationCount(repetition, this.getRepetitionIterationCount(repetition) + 1);
        }
    }
    private setRepetitionIterationCount(repetition: Repetition, iterationCount: number): number {
        const i: number = this.repetitionIterationCountDictKeys.indexOf(repetition);
        if (i === -1) {
            this.repetitionIterationCountDictKeys.push(repetition);
            this.repetitionIterationCountDictValues.push(iterationCount);
        } else {
            this.repetitionIterationCountDictValues[i] = iterationCount;
        }
        return iterationCount;
    }
    private getRepetitionIterationCount(rep: Repetition): number {
        const i: number = this.repetitionIterationCountDictKeys.indexOf(rep);
        if (i !== -1) {
            return this.repetitionIterationCountDictValues[i];
        }
    }
/*    private moveTempoIndexToTimestamp(measureNumber: number): void {
        for (let index: number = 0; index < this.manager.MusicSheet.TimestampSortedTempoExpressionsList.length; index++) {
            if (this.manager.MusicSheet.TimestampSortedTempoExpressionsList[index].SourceMeasureParent.MeasureNumber >= measureNumber) {
                this.currentTempoEntryIndex = Math.Max(-1, index - 1);
                return
            }
        }
    }
    private getNextTempoEntryTimestamp(): Fraction {
        if (this.currentTempoEntryIndex >= this.manager.MusicSheet.TimestampSortedTempoExpressionsList.length - 1) {
            return new Fraction(99999, 1);
        }
        return this.manager.MusicSheet.TimestampSortedTempoExpressionsList[this.currentTempoEntryIndex + 1].SourceMeasureParent.AbsoluteTimestamp +
        this.manager.MusicSheet.TimestampSortedTempoExpressionsList[this.currentTempoEntryIndex + 1].Timestamp;
    }
    private moveToNextDynamic(): void {
        this.currentDynamicEntryIndex++;
        this.currentDynamicChangingExpressions.Clear();
        let curDynamicEntry: DynamicsContainer = this.manager.MusicSheet.TimestampSortedDynamicExpressionsList[this.currentDynamicEntryIndex];
        this.currentDynamicChangingExpressions.push(curDynamicEntry);
        let tsNow: Fraction = curDynamicEntry.parMultiExpression().AbsoluteTimestamp;
        for (let i: number = this.currentDynamicEntryIndex + 1; i < this.manager.MusicSheet.TimestampSortedDynamicExpressionsList.length; i++) {
            curDynamicEntry = this.manager.MusicSheet.TimestampSortedDynamicExpressionsList[i];
            if ((curDynamicEntry.parMultiExpression().AbsoluteTimestamp !== tsNow)) { break; }
            this.currentDynamicEntryIndex = i;
            this.currentDynamicChangingExpressions.push(curDynamicEntry);
        }
    }
    private moveDynamicIndexToTimestamp(absoluteTimestamp: Fraction): void {
        let dynamics: DynamicsContainer[] = this.manager.MusicSheet.TimestampSortedDynamicExpressionsList;
        for (let index: number = 0; index < dynamics.length; index++) {
            if (dynamics[index].parMultiExpression().AbsoluteTimestamp.gte(absoluteTimestamp)) {
                this.currentDynamicEntryIndex = Math.Max(0, index - 1);
                return
            }
        }
    }
    private getNextDynamicsEntryTimestamp(): Fraction {
        if (this.currentDynamicEntryIndex >= this.manager.MusicSheet.TimestampSortedDynamicExpressionsList.length - 1) {
            return new Fraction(99999, 1);
        }
        return this.manager.MusicSheet.TimestampSortedDynamicExpressionsList[this.currentDynamicEntryIndex + 1].parMultiExpression().AbsoluteTimestamp;
    }
    */
    private handleRepetitionsAtMeasureBegin(): void {
        for (let idx: number = 0, len: number = this.currentMeasure.FirstRepetitionInstructions.length; idx < len; ++idx) {
            const repetitionInstruction: RepetitionInstruction = this.currentMeasure.FirstRepetitionInstructions[idx];
            if (!repetitionInstruction.parentRepetition) { continue; }
            const currentRepetition: Repetition = repetitionInstruction.parentRepetition;
            this.currentRepetition = currentRepetition;
            if (currentRepetition.StartIndex === this.currentMeasureIndex) {
                if (
                  this.JumpResponsibleRepetition !== undefined &&
                  currentRepetition !== this.JumpResponsibleRepetition &&
                  currentRepetition.StartIndex >= this.JumpResponsibleRepetition.StartIndex &&
                  currentRepetition.EndIndex <= this.JumpResponsibleRepetition.EndIndex
                ) {
                    this.restartNestedRepetition(currentRepetition);
                }
            }
        }
    }

    /**
     * Starts a repetition again that lies within the repetition that jumped last: it is played with all its passes again.
     * After a D.C. or D.S., repeats are not taken again: it is played once, as its last pass (with its last ending).
     */
    private restartNestedRepetition(repetition: Repetition): void {
        if (this.replayedRepetitionFromWords) {
            this.setRepetitionIterationCount(repetition, repetition.UserNumberOfRepetitions);
        } else {
            this.resetRepetitionIterationCount(repetition);
        }
    }

    private handleRepetitionsAtMeasureEnd(): void {
        for (let idx: number = 0, len: number = this.currentMeasure.LastRepetitionInstructions.length; idx < len; ++idx) {
            const repetitionInstruction: RepetitionInstruction = this.currentMeasure.LastRepetitionInstructions[idx];
            const currentRepetition: Repetition = repetitionInstruction.parentRepetition;
            if (!currentRepetition) { continue; }
            if (currentRepetition.BackwardJumpInstructions.indexOf(repetitionInstruction) > -1) {
                if (this.getRepetitionIterationCount(currentRepetition) < currentRepetition.UserNumberOfRepetitions &&
                    !currentRepetition.SkipRepetition && !this.musicSheet.Rules.CursorIgnoreRepetitions) {
                    this.doBackJump(currentRepetition);
                    return;
                }
            }
            if (repetitionInstruction === currentRepetition.forwardJumpInstruction) {
                if (
                  this.JumpResponsibleRepetition !== undefined
                  && currentRepetition !== this.JumpResponsibleRepetition
                  && currentRepetition.StartIndex >= this.JumpResponsibleRepetition.StartIndex
                  && currentRepetition.EndIndex <= this.JumpResponsibleRepetition.EndIndex) {
                    this.restartNestedRepetition(currentRepetition);
                }

                if (this.repetitionIterationCountDictKeys.includes(currentRepetition)) {
                    const forwardJumpTargetMeasureIndex: number = currentRepetition.getForwardJumpTargetForIteration(
                        this.getRepetitionIterationCount(currentRepetition));

                    // The ending or coda to jump to lies after this measure. A target at or before it (e.g. from a "2." bracket
                    //   placed before the "1." bracket) would be jumped to on every pass, endlessly: then the measures just go on.
                    if (forwardJumpTargetMeasureIndex > this.currentMeasureIndex) {
                        this.currentMeasureIndex = forwardJumpTargetMeasureIndex;
                        this.currentMeasure = this.musicSheet.SourceMeasures[this.currentMeasureIndex];
                        this.currentVoiceEntryIndex = -1;
                        this.jumpResponsibleRepetition = currentRepetition;
                        this.forwardJumpOccurred = true;
                        if (currentRepetition === this.replayedRepetitionFromWords) {
                            // the coda or the last ending is played for the first time
                            this.replayedRepetitionFromWords = undefined;
                        }
                        return;
                    }
                    if (forwardJumpTargetMeasureIndex === -2) {
                        // The piece ends at this Fine. As at the end of the last measure, the iterator still moves past this
                        //   measure (no return here): Cursor.update() moves it back into this measure and forth again to draw
                        //   the cursor at the end, and only passing the Fine again ends it again.
                        this.endReached = true;
                    }
                }
            }
        }
        this.currentMeasureIndex++;
        this.skipEndingsOfOtherPasses();
        if (this.JumpResponsibleRepetition !== undefined && this.currentMeasureIndex > this.JumpResponsibleRepetition.EndIndex) {
            this.jumpResponsibleRepetition = undefined;
        }
        if (this.replayedRepetitionFromWords && this.currentMeasureIndex > this.replayedRepetitionFromWords.EndIndex) {
            this.replayedRepetitionFromWords = undefined;
        }
    }

    /**
     * Moves past the endings starting at the current measure that are for other passes of their repeat on its last pass,
     * e.g. past a second ending after the first ending "1, 3" on the third pass. (The passes before jump back at the end of
     * their ending, and over the endings before theirs, see the repeat's forward jump in handleRepetitionsAtMeasureEnd().)
     */
    private skipEndingsOfOtherPasses(): void {
        for (let skipped: {repetition: Repetition, ending: RepetitionEndingPart} = this.findEndingOfOtherPass(); skipped;
             skipped = this.findEndingOfOtherPass()) {
            this.currentMeasureIndex = skipped.ending.part.EndIndex + 1;
            this.jumpResponsibleRepetition = skipped.repetition;
            this.forwardJumpOccurred = true;
        }
    }

    /** The ending starting at the current measure, with its repeat, if the repeat is on its last pass and that pass has another ending. */
    private findEndingOfOtherPass(): {repetition: Repetition, ending: RepetitionEndingPart} {
        if (this.musicSheet.Rules.CursorIgnoreRepetitions) {
            return undefined;
        }
        for (const instruction of this.musicSheet.SourceMeasures[this.currentMeasureIndex]?.FirstRepetitionInstructions ?? []) {
            const repetition: Repetition = instruction.parentRepetition;
            // (only a repeat's: endings that the repetition of a D.C. or D.S. took, e.g. one with no forward repeat after its
            //   segno, are played as they come)
            if (instruction.type !== RepetitionInstructionEnum.Ending || instruction.alignment !== AlignmentType.Begin ||
                !repetition || repetition.FromWords || repetition.SkipRepetition || !this.repetitionIterationCountDictKeys.includes(repetition)) {
                continue;
            }
            const pass: number = this.getRepetitionIterationCount(repetition);
            const ending: RepetitionEndingPart = repetition.EndingParts.find(
                (part: RepetitionEndingPart): boolean => part.part.StartIndex === this.currentMeasureIndex);
            const passEndingStartIndex: number = repetition.getForwardJumpTargetForIteration(pass);
            if (pass >= repetition.UserNumberOfRepetitions && ending && passEndingStartIndex >= 0 &&
                passEndingStartIndex !== this.currentMeasureIndex) {
                return {repetition: repetition, ending: ending};
            }
        }
        return undefined;
    }
    private doBackJump(currentRepetition: Repetition): void {
        if (currentRepetition.SkipRepetition || this.musicSheet.Rules.CursorIgnoreRepetitions) {
            return;
        }
        this.currentMeasureIndex = currentRepetition.getBackwardJumpTarget();
        this.currentMeasure = this.musicSheet.SourceMeasures[this.currentMeasureIndex];
        this.currentVoiceEntryIndex = -1;
        this.incrementRepetitionIterationCount(currentRepetition);
        this.jumpResponsibleRepetition = currentRepetition;
        this.backJumpOccurred = true;
        if (currentRepetition.FromWords) { // D.C. or D.S.
            this.replayedRepetitionFromWords = currentRepetition;
        }
    }
    private activateCurrentRhythmInstructions(): void {
        if (
          this.currentMeasure !== undefined &&
          this.currentMeasure.FirstInstructionsStaffEntries.length > 0 &&
          this.currentMeasure.FirstInstructionsStaffEntries[0] !== undefined
        ) {
            const instructions: AbstractNotationInstruction[] = this.currentMeasure.FirstInstructionsStaffEntries[0].Instructions;
            for (let idx: number = 0, len: number = instructions.length; idx < len; ++idx) {
                const abstractNotationInstruction: AbstractNotationInstruction = instructions[idx];
                if (abstractNotationInstruction instanceof RhythmInstruction) {
                    this.musicSheet.SheetPlaybackSetting.rhythm = (<RhythmInstruction>abstractNotationInstruction).Rhythm;
                }
            }
        }
    }
    private activateCurrentDynamicOrTempoInstructions(): void {
        const timeSortedDynamics: DynamicsContainer[] = this.musicSheet.TimestampSortedDynamicExpressionsList;
        // Rebuild all staves after a backward jump across a dynamic change.
        if (this.currentDynamicEntryIndex > 0 &&
            timeSortedDynamics[this.currentDynamicEntryIndex - 1].parMultiExpression().AbsolutePlaybackTimestamp.gt(this.CurrentSourceTimestamp)) {
            this.currentDynamicEntryIndex = 0;
            this.activeDynamicExpressions.fill(undefined);
        }
        const changedStaves: Set<number> = new Set();
        while (
          this.currentDynamicEntryIndex < timeSortedDynamics.length &&
          timeSortedDynamics[this.currentDynamicEntryIndex].parMultiExpression().AbsolutePlaybackTimestamp.lte(this.CurrentSourceTimestamp)
        ) {
            const dynamicsContainer: DynamicsContainer = timeSortedDynamics[this.currentDynamicEntryIndex];
            const staffIndex: number = dynamicsContainer.staffNumber;
            this.activeDynamicExpressions[staffIndex] = dynamicsContainer.continuousDynamicExpression ??
                dynamicsContainer.instantaneousDynamicExpression;
            changedStaves.add(staffIndex);
            this.currentDynamicEntryIndex++;
        }
        this.currentDynamicChangingExpressions.length = 0;
        for (let staffIndex: number = 0; staffIndex < this.activeDynamicExpressions.length; staffIndex++) {
            if (this.activeDynamicExpressions[staffIndex]) {
                let startTime: Fraction;
                let endTime: Fraction;
                if (this.activeDynamicExpressions[staffIndex] instanceof ContinuousDynamicExpression) {
                    const continuousDynamic: ContinuousDynamicExpression = <ContinuousDynamicExpression>this.activeDynamicExpressions[staffIndex];
                    startTime = continuousDynamic.StartMultiExpression.AbsolutePlaybackTimestamp;
                    endTime = continuousDynamic.EndMultiExpression.AbsolutePlaybackTimestamp;
                    if (this.CurrentSourceTimestamp.gte(startTime) && this.CurrentSourceTimestamp.lte(endTime)) {
                        this.currentDynamicChangingExpressions.push(new DynamicsContainer(continuousDynamic, staffIndex));
                    }
                } else {
                    const instantaneousDynamic: InstantaneousDynamicExpression = <InstantaneousDynamicExpression>this.activeDynamicExpressions[staffIndex];
                    if (changedStaves.has(staffIndex)) {
                        this.currentDynamicChangingExpressions.push(new DynamicsContainer(instantaneousDynamic, staffIndex));
                    }
                }
            }
        }
        const timeSortedTempoExpressions: MultiTempoExpression[] = this.musicSheet.TimestampSortedTempoExpressionsList;

        // Keep the index just after the last instruction at or before the source position.
        // Recompute the active expression from that index so reverse traversal cannot retain a future tempo.
        while (this.currentTempoEntryIndex > 0 &&
            timeSortedTempoExpressions[this.currentTempoEntryIndex - 1].AbsolutePlaybackTimestamp.gt(this.CurrentSourceTimestamp)) {
            this.currentTempoEntryIndex--;
        }

        while (
          this.currentTempoEntryIndex < timeSortedTempoExpressions.length &&
          timeSortedTempoExpressions[this.currentTempoEntryIndex].AbsolutePlaybackTimestamp.lte(this.CurrentSourceTimestamp)
        ) {
            this.currentTempoEntryIndex++;
        }
        let activeIndex: number = this.currentTempoEntryIndex - 1;
        // Explicit sound sets the baseline, but must not suppress a simultaneous continuous change when interpolation is enabled.
        const activeTimestamp: Fraction = timeSortedTempoExpressions[activeIndex]?.AbsolutePlaybackTimestamp;
        let soundIndex: number = -1;
        let continuousIndex: number = -1;
        for (let i: number = activeIndex; i >= 0 && timeSortedTempoExpressions[i].AbsolutePlaybackTimestamp.Equals(activeTimestamp); i--) {
            const expression: MultiTempoExpression = timeSortedTempoExpressions[i];
            if (soundIndex < 0 && expression.PlaybackTempoInBpm > 0) {
                soundIndex = i;
            }
            if (continuousIndex < 0 && expression.ContinuousTempo) {
                continuousIndex = i;
            }
        }
        if (continuousIndex >= 0 && this.currentMeasure.Rules.UseInterpolatedTempoForAccelerandoEtc) {
            activeIndex = continuousIndex;
        } else if (soundIndex >= 0) {
            activeIndex = soundIndex;
        }
        this.activeTempoExpression = timeSortedTempoExpressions[activeIndex];
        this.currentTempoChangingExpression = this.activeTempoExpression;
    }

    /**
     * Moves back to the previous vertical container: the previous one in the current measure, the last one of the
     * source-previous measure (repetitions are not unrolled backwards), or the front of the sheet.
     * Keeps the enrolled timestamp consistent with the source position: the measure durations that recursiveMove()
     * added to it when leaving a measure forward are subtracted again when moving back into that measure,
     * so that moving back and forth across a measure boundary is neutral.
     */
    private recursiveMoveBack(): void {
       if (this.currentVoiceEntryIndex > 0 ) {
            if (this.currentVoiceEntryIndex === this.currentMeasure.VerticalSourceStaffEntryContainers.length) {
                // coming back from the end of the sheet: recursiveMove() left the index behind the last container of the
                //   last measure and had added the measure's duration to the enrolled timestamp when it left the measure,
                //   which the positions inside the measure must not include.
                //   (An end set by Sheet.SelectionEnd is reached at a container of the measure, without that addition.)
                this.currentEnrolledMeasureTimestamp.Sub(this.currentMeasure.Duration);
            }
            this.currentVoiceEntryIndex--;
            const currentContainer: VerticalSourceStaffEntryContainer = this.currentMeasure.VerticalSourceStaffEntryContainers[this.currentVoiceEntryIndex];
            this.currentVoiceEntries = this.getVoiceEntries(currentContainer);
            this.currentVerticalContainerInMeasureTimestamp = currentContainer.Timestamp;
            this.currentRelativeInMeasureTimestamp = this.currentVerticalContainerInMeasureTimestamp;
            this.currentTimeStamp = Fraction.plus(this.currentMeasure.AbsoluteTimestamp, this.currentVerticalContainerInMeasureTimestamp);
            this.activateCurrentDynamicOrTempoInstructions();
            // re-check endReached
            const selectionEnd: Fraction = this.musicSheet.SelectionEnd;
            if (selectionEnd && this.currentTimeStamp.lt(selectionEnd)) {
                this.endReached = false;
            }
            this.currentMeasureIndex = this.musicSheet.SourceMeasures.indexOf(this.CurrentMeasure);
            return;
        }
        else if (this.currentVoiceEntryIndex === 0  && this.currentMeasureIndex !== 0) {
            const m: SourceMeasure = this.musicSheet.SourceMeasures[this.currentMeasureIndex-1];
            // moving back into the previous measure: undo what recursiveMove() added when it left that measure forward
            this.currentEnrolledMeasureTimestamp.Sub(m.Duration);
            this.currentMeasureIndex--;
            this.currentMeasure = this.musicSheet.SourceMeasures[this.currentMeasureIndex];
            const currentContainer: VerticalSourceStaffEntryContainer = m.VerticalSourceStaffEntryContainers[m.VerticalSourceStaffEntryContainers.length-1];
            this.currentVoiceEntries = this.getVoiceEntries(currentContainer);
            this.currentVerticalContainerInMeasureTimestamp = currentContainer.Timestamp;
            this.currentVoiceEntryIndex = m.VerticalSourceStaffEntryContainers.length-1;
            this.currentRelativeInMeasureTimestamp = this.currentVerticalContainerInMeasureTimestamp;
            this.currentTimeStamp = Fraction.plus(this.currentMeasure.AbsoluteTimestamp, currentContainer.Timestamp);
            this.activateCurrentDynamicOrTempoInstructions();
            // re-check endReached
            const selectionEnd: Fraction = this.musicSheet.SelectionEnd;
            if (selectionEnd && this.currentTimeStamp.lt(selectionEnd)) {
                this.endReached = false;
            }
            return;
        }
        // we reached the beginning
        this.frontReached = true;
        this.currentTimeStamp = new Fraction(-1, 1);
    }

    private recursiveMove(): void {
        this.currentVoiceEntryIndex++; // TODO handle hidden part: skip hidden voice if requested by parameter
        if (this.currentVoiceEntryIndex === 0) {
            this.handleRepetitionsAtMeasureBegin();
            this.activateCurrentRhythmInstructions();
        }
        // everything fine, no complications
        if (this.currentVoiceEntryIndex >= 0 && this.currentVoiceEntryIndex < this.currentMeasure.VerticalSourceStaffEntryContainers.length) {
            const currentContainer: VerticalSourceStaffEntryContainer = this.currentMeasure.VerticalSourceStaffEntryContainers[this.currentVoiceEntryIndex];
            this.currentVoiceEntries = this.getVoiceEntries(currentContainer);
            this.currentVerticalContainerInMeasureTimestamp = currentContainer.Timestamp;
            this.currentRelativeInMeasureTimestamp = this.currentVerticalContainerInMeasureTimestamp;
            this.currentTimeStamp = Fraction.plus(this.currentMeasure.AbsoluteTimestamp, this.currentVerticalContainerInMeasureTimestamp);
            const selectionEnd: Fraction = this.musicSheet.SelectionEnd;
            // TODO handle selectionEnd undefined, can happen in Beethoven Ferne Geliebte
            if (selectionEnd && this.currentTimeStamp.gte(selectionEnd)) {
                this.endReached = true;
            }
            this.activateCurrentDynamicOrTempoInstructions();
            return;
        }
        this.currentEnrolledMeasureTimestamp.Add(this.currentMeasure.Duration);
        this.handleRepetitionsAtMeasureEnd();
        if (this.currentMeasureIndex >= 0 && this.currentMeasureIndex < this.musicSheet.SourceMeasures.length) {
            this.currentMeasure = this.musicSheet.SourceMeasures[this.currentMeasureIndex];
            this.currentTimeStamp = Fraction.plus(this.currentMeasure.AbsoluteTimestamp, this.currentVerticalContainerInMeasureTimestamp);
            this.currentVoiceEntryIndex = -1;
            this.recursiveMove();
            return;
        }
        // we reached the end
        this.currentVerticalContainerInMeasureTimestamp = new Fraction();
        this.currentMeasure = undefined;
        this.currentVoiceEntries = undefined;
        this.endReached = true;
    }

    /**
     * helper function for moveToNextVisibleVoiceEntry and moveToPreviousVisibleVoiceEntry
     * Get all entries and check if there is at least one valid entry in the list
     * @param notesOnly
     */
    private checkEntries(notesOnly: boolean): boolean {
        const tlist: VoiceEntry[] = this.CurrentVisibleVoiceEntries();
        if (tlist.length > 0) {
            if (!notesOnly) { return true; }
            for (let idx: number = 0, len: number = tlist.length; idx < len; ++idx) {
                const entry: VoiceEntry = tlist[idx];
                if (entry.Notes[0].Pitch) { return true; }
            }
        }
        return false;
    }
    private getVisibleEntries(entry: VoiceEntry, visibleEntries: VoiceEntry[]): void {
        if (entry.ParentVoice.Visible) {
            let anyNoteVisible: boolean = false;
            for (const note of entry.Notes) {
                if (note.isVisible() && note.Notehead?.Shape !== NoteHeadShape.NONE || note.ReplacedBySlash) { // a slash is visible in its place
                    anyNoteVisible = true;
                    break;
                }
            }
            if (!anyNoteVisible && this.SkipInvisibleNotes) {
                return;
            }
            visibleEntries.push(entry);
        }
    }
    private getAudibleEntries(entry: VoiceEntry, audibleEntries: VoiceEntry[]): void {
        // is it a tied note?
        if (entry.hasTie()) {
            // Only skip the whole entry if EVERY note is tied from a previous note (i.e. there is
            //   nothing to re-articulate). A chord can mix notes tied from the previous entry with
            //   notes that are merely slurred / not tied at all, and those must still sound - so we
            //   must not drop the whole entry based on the first note alone. Players should skip the
            //   tied-continuation notes left in an audible entry (note.NoteTie.StartNote !== note),
            //   so they aren't re-articulated.
            const allNotesTiedFromPrevious: boolean = entry.Notes.every(
                (note: Note) => note.NoteTie !== undefined && note.NoteTie.StartNote !== note);
            if (allNotesTiedFromPrevious) {
                return;
            }
        }

        if (entry.ParentVoice.Audible && entry.ParentSourceStaffEntry.ParentStaff.audible) {
            audibleEntries.push(entry);
        }
    }
    private getScoreFollowingEntries(entry: VoiceEntry, followingEntries: VoiceEntry[]): void {
        if (entry.ParentVoice.Following && entry.ParentVoice.Parent.Following) {
            followingEntries.push(entry);
        }
    }
    private getVoiceEntries(container: VerticalSourceStaffEntryContainer): VoiceEntry[] {
        const entries: VoiceEntry[] = [];
        for (const sourceStaffEntry of container.StaffEntries) {
            if (!sourceStaffEntry) { continue; }
            for (const voiceEntry of sourceStaffEntry.VoiceEntries) {
                entries.push(voiceEntry);
            }
        }
        return entries;
    }


}
