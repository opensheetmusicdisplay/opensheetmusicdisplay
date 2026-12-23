import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { GraphicalContinuousDynamicExpression } from "../../../src/MusicalScore/Graphical/GraphicalContinuousDynamicExpression";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";

describe("Staff scale of hairpins across a staff size change", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    /** A crescendo from measure 3 to 10 over three systems: the first at the given staff size, the others at 100%.
     *  On a piano it is between the staves: below the upper staff or above the lower one. */
    function score(firstSize: number, placement: string, piano: boolean = false): string {
        const steps: string[] = ["C", "D", "E", "F"];
        const pianoNotes: string = steps.map(step => note(step, 5, 1, "quarter", { staff: 1 })).join("") + "<backup><duration>4</duration></backup>" +
            steps.map(step => note(step, 3, 1, "quarter", { staff: 2, voice: 5 })).join("");
        const notes: string = piano ? pianoNotes : steps.map(step => note(step, 5, 1, "quarter")).join("");
        const staff: string = piano ? `<staff>${placement === "below" ? 1 : 2}</staff>` : "";
        const wedge: (type: string) => string =
            type => `<direction placement="${placement}"><direction-type><wedge type="${type}"/></direction-type>${staff}</direction>`;
        const details: (percent: number, numberAttribute: string) => string =
            (percent, numberAttribute) => `<staff-details${numberAttribute}><staff-size>${percent}</staff-size></staff-details>`;
        const size: (percent: number) => string = percent =>
            `<attributes>${piano ? details(percent, ' number="1"') + details(percent, ' number="2"') : details(percent, "")}</attributes>`;
        return partwise([Array.from({ length: 10 }, (_, index) => {
            const measure: number = index + 1;
            const start: string = measure === 1 ? attributes(1, piano) + size(firstSize) :
                measure === 5 ? '<print new-system="yes"/>' + size(100) : measure === 9 ? '<print new-system="yes"/>' : "";
            return start + (measure === 3 ? wedge("crescendo") : measure === 10 ? wedge("stop") : "") + notes;
        })]);
    }

    /** The distance of each split hairpin part's center from its staff, after the first system. */
    async function distancesAfterFirstSystem(firstSize: number, placement: string, piano: boolean = false): Promise<number[]> {
        fixture.osmd.EngravingRules.StaffSizeFromXML = true;
        fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
        await fixture.osmd.load(score(firstSize, placement, piano));
        fixture.osmd.render();
        const staffLines: StaffLine[] = fixture.systems().map(system => system.StaffLines[piano && placement === "above" ? 1 : 0]);
        expect(staffLines.length).to.equal(3);
        expect(staffLines.map(staffLine => staffLine.Scale)).to.deep.equal([firstSize / 100, 1, 1]);
        return staffLines.slice(1).map(staffLine => {
            const wedges: GraphicalContinuousDynamicExpression[] = staffLine.AbstractExpressions.filter(
                expression => expression instanceof GraphicalContinuousDynamicExpression) as GraphicalContinuousDynamicExpression[];
            expect(wedges.length).to.equal(1);
            const ys: number[] = wedges[0].Lines.flatMap(line => [line.Start.y, line.End.y]);
            const center: number = (Math.min(...ys) + Math.max(...ys)) / 2;
            return placement === "below" ? center - staffLine.StaffHeight : -center;
        });
    }

    for (const placement of ["below", "above"]) {
        it(`takes the opening and clearance of the parts ${placement} the staff from their own staffline`, async () => {
            const control: number[] = await distancesAfterFirstSystem(100, placement);
            const changed: number[] = await distancesAfterFirstSystem(25, placement);
            control.forEach((distance: number, index: number) => {
                expect(distance).to.be.greaterThan(0);
                expect(changed[index] / distance, `system ${index + 2}`).to.be.within(0.9, 1.1);
            });
        });

        it(`places the parts ${placement} a piano staff in the gap between the staves of their own system`, async () => {
            const control: number[] = await distancesAfterFirstSystem(100, placement, true);
            for (const firstSize of [25, 200]) {
                const changed: number[] = await distancesAfterFirstSystem(firstSize, placement, true);
                control.forEach((distance: number, index: number) => {
                    expect(distance).to.be.greaterThan(0);
                    expect(changed[index] / distance, `${firstSize}%, system ${index + 2}`).to.be.within(0.9, 1.1);
                });
            }
        });
    }
});
