import { expect } from "vitest";
import { TestUtils } from "../../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";

describe("Stem alignment", (): void => {
    let div: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach((): void => {
        div = TestUtils.getDivElement(document);
        osmd = TestUtils.createOpenSheetMusicDisplay(div);
    });

    afterEach((): void => {
        osmd.clear();
        div.remove();
    });

    async function render(notes: string): Promise<void> {
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
            <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
            <part id="P1"><measure number="1"><attributes><divisions>2</divisions>
            <time><beats>4</beats><beat-type>4</beat-type></time></attributes>
            ${notes}</measure></part></score-partwise>`);
        osmd.render();
    }

    it.each([0.15, 0.1])("aligns eighth-note stems of width %s with heads and flags", async (width: number): Promise<void> => {
        osmd.EngravingRules.StemWidth = width;
        const notes: string = ["up", "down"].map((direction: string): string =>
            `<note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration>
            <type>eighth</type><stem>${direction}</stem></note>`).join("");
        await render(notes);
        const stems: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-stem");
        const flags: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-flag");
        const heads: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-notehead");
        expect(stems.length).to.equal(2);
        stems.forEach((stem: SVGPathElement, i: number): void => {
            const base: DOMPoint = stem.getPointAtLength(0);
            const tip: DOMPoint = stem.getPointAtLength(stem.getTotalLength());
            const halfWidth: number = width * 5; // ten pixels per staff space
            expect(flags[i].getBBox().x).to.be.closeTo(tip.x - halfWidth, 0.02);
            const outerEdge: number = base.x + (i === 0 ? 1 : -1) * (halfWidth - 0.1);
            expect(heads[i].isPointInFill(new DOMPoint(outerEdge, base.y))).to.equal(true);
            expect(flags[i].isPointInFill(new DOMPoint(tip.x + halfWidth - 0.1, tip.y))).to.equal(true);
        });
    });
});
