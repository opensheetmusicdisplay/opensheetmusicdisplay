import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { SourceStaffEntry } from "../../../src/MusicalScore/VoiceData/SourceStaffEntry";

/**
 * A MusicXML file without <divisions> says nowhere how long a <duration> of 1 is, so it's estimated from the <duration>
 * and <type> of the first note (#371).
 */
describe("Divisions estimated from the notes, for a file without <divisions>", () => {
    /** A note, or a rest if rest is given, of the given <duration> (256 to a quarter note), <type> and number of dots. */
    function note(duration: number, type: string, dots: number = 0, rest?: string): string {
        return `<note>${rest ?? "<pitch><step>F</step><octave>4</octave></pitch>"}<duration>${duration}</duration>` +
            `<type>${type}</type>${"<dot/>".repeat(dots)}</note>`;
    }

    /** Loads and renders a part with these measures, and gives the lengths of the notes of each, in whole notes. */
    async function noteLengths(beats: number, measures: string[]): Promise<number[][]> {
        const container: HTMLElement = TestUtils.getDivElement(document);
        const osmd: OpenSheetMusicDisplay = TestUtils.createOpenSheetMusicDisplay(container);
        onTestFinished((): void => {
            osmd.clear();
            container.remove();
        });
        const attributes: string = `<attributes><time><beats>${beats}</beats><beat-type>4</beat-type></time></attributes>`;
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1">
            <part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">` +
            measures.map((notes: string, index: number) =>
                `<measure number="${index + 1}">${index === 0 ? attributes : ""}${notes}</measure>`).join("") +
            "</part></score-partwise>");
        osmd.render();
        return osmd.Sheet.SourceMeasures.map(measure => measure.VerticalSourceStaffEntryContainers.map(
            entryContainer => (entryContainer.StaffEntries[0] as SourceStaffEntry).VoiceEntries[0].Notes[0].Length.RealValue));
    }

    it("a dotted first note: its <duration> includes the dot", async () => {
        const measure: string = note(384, "quarter", 1) + note(128, "eighth") + note(384, "quarter", 1) + note(128, "eighth");
        expect(await noteLengths(4, [measure])).to.deep.equal([[3 / 8, 1 / 8, 3 / 8, 1 / 8]]);
    });

    it("a double dotted first note", async () => {
        const measure: string = note(448, "quarter", 2) + note(64, "16th") + note(512, "half");
        expect(await noteLengths(4, [measure])).to.deep.equal([[7 / 16, 1 / 16, 1 / 2]]);
    });

    it("a dotted first note whose <duration> leaves out the dot: a fraction of divisions isn't taken", async () => {
        const measure: string = note(256, "quarter", 1) + note(128, "eighth") + note(256, "quarter", 1) + note(128, "eighth");
        expect(await noteLengths(4, [measure])).to.deep.equal([[1 / 4, 1 / 8, 1 / 4, 1 / 8]]);
    });

    it("a whole measure rest of type whole in 3/4 is passed over for a later note", async () => {
        const measures: string[] = [note(768, "whole", 0, "<rest measure=\"yes\"/>"), note(256, "quarter").repeat(3)];
        expect(await noteLengths(3, measures)).to.deep.equal([[3 / 4], [1 / 4, 1 / 4, 1 / 4]]);
    });

    it("a whole measure rest is used rather than a note after new <divisions>", async () => {
        const measures: string[] = [note(1024, "whole", 0, "<rest measure=\"yes\"/>"),
            "<attributes><divisions>512</divisions></attributes>" + note(512, "quarter").repeat(4)];
        expect(await noteLengths(4, measures)).to.deep.equal([[1], [1 / 4, 1 / 4, 1 / 4, 1 / 4]]);
    });

    it("a note before new <divisions> in its measure is still used", async () => {
        const measures: string[] = [note(768, "whole", 0, "<rest measure=\"yes\"/>"),
            note(256, "quarter").repeat(3) + "<attributes><divisions>512</divisions></attributes>"];
        expect(await noteLengths(3, measures)).to.deep.equal([[3 / 4], [1 / 4, 1 / 4, 1 / 4]]);
    });

    it("a score of only whole measure rests still loads", async () => {
        const measure: string = note(1024, "whole", 0, "<rest measure=\"yes\"/>");
        expect(await noteLengths(4, [measure, measure])).to.deep.equal([[1], [1]]);
    });
});
