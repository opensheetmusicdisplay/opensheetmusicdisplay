import { EngravingRules } from "../Graphical/EngravingRules";
import {Voice} from "./Voice";
import {Instrument} from "../Instrument";
import { Tie } from "./Tie";

export class Staff {

    constructor(parentInstrument: Instrument, instrumentStaffId: number) {
        this.parentInstrument = parentInstrument;
        this.id = instrumentStaffId;
        this.audible = true;
        this.Visible = true;
        this.following = true;
    }

    public idInMusicSheet: number;
    public audible: boolean;
    public Visible: boolean;
    public following: boolean;
    public isTab: boolean = false;

    private parentInstrument: Instrument;
    private voices: Voice[] = [];
    private volume: number = 1;
    private id: number;
    private stafflineCount: number = 5;
    /** The number of staff lines the XML gives (<staff-lines>), undefined if it gives none.
     *  The percussion one-line layout keeps it, see EngravingRules.PercussionKeepXMLStafflineCount.
     */
    public xmlStafflineCount: number;
    /** The open strings of a tablature staff in halftones (like Pitch.getHalfTone()), from the lowest string (the bottom line),
     *  as the XML gives them (<staff-tuning>). Empty if it gives none. */
    public StringTuning: number[] = [];
    public hasLyrics: boolean = false;
    /** The staff's size relative to the other staves (1 = 100%, 0.6 = 60%). Undefined (the default), 0, negative or NaN
     *  means unset: the XML size with EngravingRules.StaffSizeFromXML, else 1. Applies to every system.
     *  It scales the line distance and everything on and around the staff, including the distances to the neighbouring
     *  staves. The notes' x positions stay those of the system. Voltas, rehearsal marks, repetition instructions and
     *  metronome marks keep their size and their distance above the staff, tempo texts their size. Line thicknesses don't scale.
     *  Takes effect with the next render(). See getEffectiveScale() for the clamped value.
     */
    public Scale: number;
    /** Whether the staff has a TAB clef in any measure, set by MusicSheetReader. Unlike isTab, it is known before the
     *  layout, so the whole staff keeps scale 1.
     * @internal
     */
    public hasTabClef: boolean = false;
    public openTieDict: { [_: number]: Tie } = {};
    /** The last valid <staff-details><staff-size> in each measure of this staff, in reading order: the measureListIndex it
     *  applies from (also when it is inside the measure) and the size in percent, the scaling attribute if given (MusicXML 4.0).
     *  Only used with EngravingRules.StaffSizeFromXML. Set by the reader. Editing it requires updateGraphic().
     * @internal
     */
    public StaffSizeXMLChanges: { measureIndex: number, size: number }[] = [];

    /** The <staff-size> in force at the given measureListIndex, or undefined if none is given up to it. */
    public getStaffSizeXMLAt(measureIndex: number): number {
        const changes: { measureIndex: number, size: number }[] = this.StaffSizeXMLChanges;
        // binary search for the last change at or before the index
        let low: number = 0;
        let high: number = changes.length;
        while (low < high) {
            const middle: number = Math.floor((low + high) / 2);
            if (changes[middle].measureIndex <= measureIndex) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        return low > 0 ? changes[low - 1].size : undefined;
    }

    /** Whether the <staff-size> changes set this staff's scale: EngravingRules.StaffSizeFromXML is on, Staff.Scale is unset,
     *  it isn't a TAB staff and it has changes.
     *  @internal
     */
    public usesStaffSizeXMLChanges(rules: EngravingRules): boolean {
        return rules.StaffSizeFromXML && !(this.Scale > 0) && !this.isTab && !this.hasTabClef && this.StaffSizeXMLChanges.length > 0;
    }

    /** The scale this staff is laid out with: Scale if set, else the XML size / 100 with EngravingRules.StaffSizeFromXML,
     *  else 1. A set size is clamped to [MinimumStaffScale, MaximumStaffScale], where the maximum wins if they conflict.
     *  An unset staff stays at 1, whatever the limits. Always 1 for TAB staves, also in the measures before a TAB clef.
     * @param measureIndex The measureListIndex for the <staff-size> in force there. Default: 0, the first measure.
     */
    public getEffectiveScale(rules: EngravingRules, measureIndex: number = 0): number {
        // isTab covers staves that the reader didn't create
        if (this.isTab || this.hasTabClef) {
            return 1; // not supported for TAB staves yet (and MuseScore exports <staff-size>150</staff-size> for their line distance)
        }
        let scale: number = this.Scale;
        if (!(scale > 0)) {
            const staffSizeXML: number = rules.StaffSizeFromXML ? this.getStaffSizeXMLAt(measureIndex) : undefined;
            if (!(staffSizeXML > 0)) {
                return 1; // unset: the default size, which the limits don't change
            }
            scale = staffSizeXML / 100;
        }
        const minimum: number = Staff.validScaleLimit(rules.MinimumStaffScale, EngravingRules.DefaultMinimumStaffScale);
        const maximum: number = Staff.validScaleLimit(rules.MaximumStaffScale, EngravingRules.DefaultMaximumStaffScale);
        return Math.min(Math.max(scale, minimum), maximum);
    }

    /** The effective scale at the first measure, then at each <staff-size> change that applies (see usesStaffSizeXMLChanges()).
     *  @internal
     */
    public getEffectiveScales(rules: EngravingRules): number[] {
        const scales: number[] = [this.getEffectiveScale(rules)];
        if (this.usesStaffSizeXMLChanges(rules)) {
            for (const change of this.StaffSizeXMLChanges) {
                scales.push(this.getEffectiveScale(rules, change.measureIndex));
            }
        }
        return scales;
    }

    /** The limit if it is positive and finite, else the default. */
    private static validScaleLimit(limit: number, defaultLimit: number): number {
        return limit > 0 && Number.isFinite(limit) ? limit : defaultLimit;
    }

    public get ParentInstrument(): Instrument {
        return this.parentInstrument;
    }
    public set ParentInstrument(value: Instrument) {
        this.parentInstrument = value;
    }
    public get Voices(): Voice[] {
        return this.voices;
    }
    public get Id(): number {
        return this.id;
    }
    public get Volume(): number {
        return this.volume;
    }
    public set Volume(value: number) {
        this.volume = value;
    }
    public get StafflineCount(): number {
        return this.stafflineCount;
    }
    public set StafflineCount(value: number) {
        this.stafflineCount = value;
    }
    /** Checks whether Staff.Visible and Staff.ParentInstrument.Visible. */
    public isVisible(): boolean {
        return this.Visible && this.ParentInstrument.Visible;
    }
}
