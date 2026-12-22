import { expect, vi } from "vitest";
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { MusicSystemBuilder } from "../../../src/MusicalScore/Graphical/MusicSystemBuilder";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";

describe("Staff scale: alignment of the staves", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    for (const scales of [[2, 2, 1], [1, 1, 1]]) {
        it(`reserves the same room for the next measure's begin instructions in each look-ahead at scales ${scales.join(", ")}`, async () => {

            const reservations: Map<number, { lookAhead: number[], own: number[] }> = new Map();
            const original: any = (MusicSystemBuilder.prototype as any).addBeginInstructions;
            vi.spyOn(MusicSystemBuilder.prototype as any, "addBeginInstructions").mockImplementation(function(this: any, ...args: any[]): number {
                const result: number = original.apply(this, args);
                const measures: GraphicalMeasure[] = args[0];
                const measureNumber: number = measures[0].MeasureNumber;
                const lookAhead: boolean = this.measureList[this.measureListIndex][0] !== measures[0];
                if (!reservations.has(measureNumber)) {
                    reservations.set(measureNumber, { lookAhead: [], own: [] });
                }
                reservations.get(measureNumber)[lookAhead ? "lookAhead" : "own"].push(result);
                return result;
            });
            fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
            await fixture.loadScaled("test_staff_scale_courtesy_signatures_notes.musicxml", scales);
            const measure3: { lookAhead: number[], own: number[] } = reservations.get(3);

            expect(measure3.lookAhead.length).to.equal(2);
            for (const [measureNumber, { lookAhead, own }] of reservations) {
                for (const reserved of lookAhead) {
                    expect(reserved, `look-aheads at measure ${measureNumber}`).to.be.closeTo(lookAhead[0], 1e-9);

                    expect(reserved, `measure ${measureNumber}: look-ahead ${lookAhead.join(", ")}, own ${own.join(", ")}`)
                        .to.be.at.most(Math.max(...own) + 1e-9);
                }
            }
        });
    }
});
