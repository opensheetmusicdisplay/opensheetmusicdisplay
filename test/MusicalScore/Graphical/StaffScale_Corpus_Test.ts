import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";

/** Work on a copy: the corpus documents are shared by all browser tests. */
function withStaffSize(sample: string, part: number, staff: number, size: number): string {
    const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
    const attributes: Element = xml.querySelectorAll("part")[part].querySelector("attributes");
    let details: Element = [...attributes.children].find(child => child.tagName === "staff-details" &&
        (child.getAttribute("number") || "1") === String(staff));
    if (!details) {
        details = xml.createElement("staff-details");
        details.setAttribute("number", String(staff));
        const following: Element = [...attributes.children].find(child =>
            ["transpose", "directive", "measure-style"].includes(child.tagName));
        attributes.insertBefore(details, following || null);
    }
    let staffSize: Element = details.querySelector("staff-size");
    if (!staffSize) {
        staffSize = xml.createElement("staff-size");
        details.appendChild(staffSize);
    }
    staffSize.textContent = String(size);
    return new XMLSerializer().serializeToString(xml);
}

describe("Staff scale on corpus scores", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    for (const enabled of [false, true]) {
        for (const sample of ["test_wedge_overlap_1477.musicxml", "test_tab_rhythm_dots.musicxml",
                              "test_tabs_x-align_vertically.musicxml", "ActorPreludeSample.xml"]) {
            it(`reads ${sample} with StaffSizeFromXML=${enabled}`, async () => {
                fixture.osmd.EngravingRules.StaffSizeFromXML = enabled;
                await fixture.osmd.load(TestUtils.getScore(sample));
                const expected: number[] = fixture.osmd.Sheet.Staves.map(staff => {
                    if (!enabled || sample.includes("tab")) {
                        return 1;
                    }
                    return sample === "ActorPreludeSample.xml" ? 1.08 : (staff === fixture.osmd.Sheet.Staves[0] ? 0.75 : 1);
                });
                expect(fixture.osmd.Sheet.Staves.map(staff => staff.getEffectiveScale(fixture.osmd.EngravingRules))).to.deep.equal(expected);
                fixture.osmd.render();
                const first: StaffLine[] = fixture.firstSystem().StaffLines;
                expect(first.map(line => line.Scale)).to.deep.equal(expected);
            });
        }
    }
    for (const sample of ["OSMD_function_test_GraceNotes.xml", "Beethoven_AnDieFerneGeliebte.xml"]) {
        it(`applies an injected staff-size only to the selected staff of ${sample}`, async () => {
            const piano: boolean = sample.includes("Beethoven");
            fixture.osmd.EngravingRules.StaffSizeFromXML = true;
            await fixture.osmd.load(withStaffSize(sample, piano ? 1 : 0, piano ? 2 : 1, 60));
            fixture.osmd.render();
            const expected: number[] = piano ? [1, 1, 0.6] : [0.6];
            expect(fixture.osmd.Sheet.Staves.map(staff => staff.getEffectiveScale(fixture.osmd.EngravingRules))).to.deep.equal(expected);
            expect(fixture.firstSystem().StaffLines.map(line => line.Scale)).to.deep.equal(expected);
            expect(fixture.staffLines().filter(line => line.Scale === 0.6).length).to.be.greaterThan(0);
        });
    }

    for (const sample of ["test_grace_note_arpeggio_ysaye.musicxml", "Test_Auto_Multirest_1.musicxml",
                          "OSMD_Function_Test_Drums_one_line_snare_plus_piano.musicxml"]) {
        it(`renders ${sample} with a staff at 60% of its default height`, async () => {
            await fixture.osmd.load(TestUtils.getScore(sample));
            fixture.osmd.render();
            const height: number = fixture.staffLines()[0].StaffHeight;
            fixture.osmd.Sheet.Staves[0].Scale = 0.6;
            expect(() => fixture.osmd.render()).not.to.throw();
            expect(fixture.staffLines()[0].Scale).to.equal(0.6);
            expect(fixture.staffLines()[0].StaffHeight).to.be.closeTo(height * 0.6, 0.001);
        });
    }

});
