import {Fraction} from "../../Common/DataObjects/Fraction";
import {Staff} from "./Staff";

/** A part of a measure of one staff that is notated in slashes without stems (`<measure-style><slash use-stems="no">`). */
export class SlashRegion {
    constructor(staff: Staff, start: Fraction, end: Fraction, slashDuration: Fraction) {
        this.staff = staff;
        this.start = start;
        this.end = end;
        this.slashDuration = slashDuration;
    }

    public staff: Staff;
    /** Start and end, relative to the start of the measure. */
    public start: Fraction;
    public end: Fraction;
    /** The time one slash stands for (`<slash-type>` and `<slash-dot>`). */
    public slashDuration: Fraction;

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
