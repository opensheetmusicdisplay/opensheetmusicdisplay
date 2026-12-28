import {Fraction} from "../../Common/DataObjects/Fraction";
import {Staff} from "./Staff";

/** The sign for a repeated beat: one slash for eighths, two for 16ths and so on, with dots for mixed rhythms. */
export interface IBeatRepeat {
    slashes: number;
    dots: boolean;
}

/** A part of a measure of one staff that is notated in slashes without stems (`<measure-style><slash use-stems="no">`), or in
 *  signs that repeat a beat (`<measure-style><beat-repeat>`). */
export class SlashRegion {
    constructor(staff: Staff, start: Fraction, end: Fraction, slashDuration: Fraction, beatRepeat: IBeatRepeat = undefined) {
        this.staff = staff;
        this.start = start;
        this.end = end;
        this.slashDuration = slashDuration;
        this.beatRepeat = beatRepeat;
    }

    public staff: Staff;
    /** Start and end, relative to the start of the measure. */
    public start: Fraction;
    public end: Fraction;
    /** The time one slash stands for (`<slash-type>` and `<slash-dot>`). */
    public slashDuration: Fraction;
    /** The sign for a repeated beat, undefined for slash notation. */
    public beatRepeat: IBeatRepeat;

    public contains(time: Fraction): boolean {
        return !time.lt(this.start) && time.lt(this.end);
    }

    /** The times of the slashes, relative to the start of the measure. */
    public get Times(): number[] {
        const times: number[] = [this.start.RealValue];
        const step: number = this.slashDuration.RealValue;
        for (let i: number = 1; step > 0 && this.start.RealValue + i * step < this.end.RealValue - Fraction.FloatInaccuracyTolerance; i++) {
            times.push(this.start.RealValue + i * step);
        }
        return times;
    }
}
