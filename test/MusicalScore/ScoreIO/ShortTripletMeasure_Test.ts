import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";

/**
 * A measure shorter than its time signature whose length has no exact fraction over the time signature's denominator,
 * e.g. 2/3 of a whole note in 4/4, had its length stored as 2.666.../4. The rounding errors added up in the start times
 * of the following measures, until a gap of almost nothing had no note value and load() failed (#371).
 */
describe("A short measure of triplets", () => {
    it("of 2/3 of a whole note in 4/4, three in a row, loads and keeps its exact length", async () => {
        const container: HTMLElement = TestUtils.getDivElement(document);
        const osmd: OpenSheetMusicDisplay = TestUtils.createOpenSheetMusicDisplay(container);
        onTestFinished((): void => {
            osmd.clear();
            container.remove();
        });
        const pitch: string = "<pitch><step>F</step><octave>4</octave></pitch>";
        const quarter: string = `<note>${pitch}<duration>3</duration><type>quarter</type></note>`;
        const tripletEighth: string = `<note>${pitch}<duration>1</duration><type>eighth</type>` +
            "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>";
        const notes: string = (quarter + tripletEighth).repeat(2);
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1">
            <part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">
            <measure number="1"><attributes><divisions>3</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
            </attributes>${notes}</measure><measure number="2">${notes}</measure><measure number="3">${notes}</measure>
            </part></score-partwise>`);
        expect(() => osmd.render()).to.not.throw();
        expect(osmd.Sheet.SourceMeasures[0].Duration.toString()).to.equal("2/3");
    });
});
