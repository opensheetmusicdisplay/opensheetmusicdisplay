import { StaffScaleFixture, attributes, note, partwise } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { GraphicalLyricEntry } from "../../../src/MusicalScore/Graphical/GraphicalLyricEntry";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";

describe("Staff scale of lyric extenders across a staff size change", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();

    /** A melisma on the last note of measure 4 that goes on into measure 5, where a new system starts at 100%.
     *  The first system has the given staff size. With a later syllable, the verse is sung again in measure 5. */
    function score(firstSize: number, laterSyllable: boolean): string {
        const lyric: (text: string, extend?: string) => string = (text, extend = "") =>
            `<lyric number="1"><syllabic>single</syllabic><text>${text}</text>${extend}</lyric>`;
        const size: (percent: number) => string = percent => `<attributes><staff-details><staff-size>${percent}</staff-size></staff-details></attributes>`;
        const sung: string = ["C", "D", "E", "F"].map(step => note(step, 5, 1, "quarter", { extra: lyric("la") })).join("");
        const measures: string[] = [attributes(1) + size(firstSize) + sung, sung, sung,
            sung.slice(0, sung.lastIndexOf("<note>")) + note("G", 5, 1, "quarter", { extra: lyric("laaa", "<extend/>") }),
            '<print new-system="yes"/>' + size(100) + ["F", "E", "D"].map(step => note(step, 5, 1, "quarter")).join("") +
            note("C", 5, 1, "quarter", { extra: laterSyllable ? lyric("la") : "" })];
        return partwise([measures]);
    }

    /** The y of the extender part in the second system, relative to its staffline. */
    async function laterExtenderY(firstSize: number, laterSyllable: boolean): Promise<number> {
        fixture.osmd.EngravingRules.StaffSizeFromXML = true;
        fixture.osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
        await fixture.osmd.load(score(firstSize, laterSyllable));
        fixture.osmd.render();
        const staffLines: StaffLine[] = fixture.staffLines();
        expect(staffLines.map(staffLine => staffLine.Scale)).to.deep.equal([firstSize / 100, 1]);
        expect(staffLines[1].LyricLines.length).to.equal(1);
        const y: number = staffLines[1].LyricLines[0].Start.y;
        if (laterSyllable) {
            const syllable: GraphicalLyricEntry = staffLines[1].Measures.flatMap(measure => measure.staffEntries).flatMap(entry => entry.LyricsEntries)[0];
            expect(y).to.be.closeTo(syllable.VerseLineY - syllable.GraphicalLabel.Label.fontHeight / 4, 1e-6);
        }
        return y;
    }

    for (const laterSyllable of [true, false]) {
        it(`puts the part after the break on the verse line of its own staffline, ${laterSyllable ? "with" : "without"} a later syllable`, async () => {
            const control: number = await laterExtenderY(100, laterSyllable);
            expect(control).to.be.greaterThan(fixture.staffLines()[1].StaffHeight);
            for (const firstSize of [25, 200]) {
                expect(await laterExtenderY(firstSize, laterSyllable) / control, `${firstSize}%`).to.be.within(0.9, 1.1);
            }
        });
    }
});
