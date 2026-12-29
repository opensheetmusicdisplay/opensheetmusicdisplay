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
            <part id="P1"><measure number="1"><attributes><divisions>32</divisions>
            <time><beats>4</beats><beat-type>4</beat-type></time></attributes>
            ${notes}</measure></part></score-partwise>`);
        osmd.render();
    }

    function pair(type: string, duration: number): string {
        return ["up", "down"].map((direction: string): string =>
            `<note><pitch><step>B</step><octave>4</octave></pitch><duration>${duration}</duration>
            <type>${type}</type><stem>${direction}</stem></note>`).join("");
    }

    const widths: number[] = [0.1, 0.15, 0.25, 0.3];
    it.each(widths)("aligns stems of width %s with black heads and flags of all lengths", async (width: number): Promise<void> => {
        osmd.EngravingRules.StemWidth = width;
        await render(pair("eighth", 16) + pair("16th", 8) + pair("32nd", 4) + pair("64th", 2) + pair("128th", 1));
        const stems: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-stem");
        const flags: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-flag");
        const heads: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-notehead");
        expect(stems.length).to.equal(10);
        expect(flags.length).to.equal(stems.length);
        stems.forEach((stem: SVGPathElement, i: number): void => {
            const base: DOMPoint = stem.getPointAtLength(0);
            const tip: DOMPoint = stem.getPointAtLength(stem.getTotalLength());
            const halfWidth: number = width * 5; // ten pixels per staff space
            expect(flags[i].getBBox().x).to.be.closeTo(tip.x - halfWidth, 0.02);
            const outerEdge: number = base.x + (i % 2 === 0 ? 1 : -1) * (halfWidth - 0.1);
            expect(heads[i].isPointInFill(new DOMPoint(outerEdge, base.y))).to.equal(true);
            expect(flags[i].isPointInFill(new DOMPoint(tip.x - halfWidth + 0.1, tip.y))).to.equal(true);
            expect(flags[i].isPointInFill(new DOMPoint(tip.x + halfWidth - 0.1, tip.y))).to.equal(true);
        });
    });

    for (const size of ["grace", "cue"]) {
        it.each(widths)(`keeps stems of width %s inside ${size} flags`, async (width: number): Promise<void> => {
            osmd.EngravingRules.StemWidth = width;
            const pitch: string = "<pitch><step>B</step><octave>4</octave></pitch>";
            const anchor: string = `<note>${pitch}<duration>32</duration><type>quarter</type></note>`;
            const pairs: string[] = ["eighth", "16th", "32nd", "64th", "128th"].map((type: string, i: number): string => {
                const duration: string = size === "cue" ? `<duration>${[16, 8, 4, 2, 1][i]}</duration>` : "";
                return ["up", "down"].map((dir: string): string =>
                    `<note><${size}/>${pitch}${duration}<type>${type}</type><stem>${dir}</stem></note>` +
                    (size === "grace" ? anchor : "")).join("");
            });
            await render(pairs.join(""));
            const flags: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-flag");
            expect(flags.length).to.equal(10);
            flags.forEach((flag: SVGPathElement): void => {
                const stem: SVGPathElement = flag.closest(".vf-stavenote").querySelector<SVGPathElement>(".vf-stem");
                const tip: DOMPoint = stem.getPointAtLength(stem.getTotalLength());
                // Check the center too. On a 16th, the two corners can land on separate parts of the flag.
                for (const offset of [0.1 - width * 5, 0, width * 5 - 0.1]) {
                    expect(flag.isPointInFill(new DOMPoint(tip.x + offset, tip.y))).to.equal(true);
                }
            });
        });
    }

    it.each(widths)("keeps stems of width %s on the rim of half notes", async (width: number): Promise<void> => {
        osmd.EngravingRules.StemWidth = width;
        await render(pair("half", 64));
        const stems: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-stem");
        const heads: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-notehead");
        expect(stems.length).to.equal(2);
        stems.forEach((stem: SVGPathElement, i: number): void => {
            const head: SVGRect = heads[i].getBBox();
            const direction: number = i === 0 ? 1 : -1;
            const edge: number = i === 0 ? head.x + head.width : head.x;
            const center: number = head.y + head.height / 2;
            const base: DOMPoint = stem.getPointAtLength(0);
            expect(heads[i].isPointInFill(new DOMPoint(edge - direction * 0.1, base.y))).to.equal(true);
            // Just inside the opening, and at both sides of the shaft beyond the head.
            const hole: DOMPoint = new DOMPoint(edge - direction * 1.45, center - direction * 3);
            expect(heads[i].isPointInFill(hole)).to.equal(false);
            expect(stem.isPointInStroke(hole)).to.equal(false);
            for (const inset of [0.1, width * 10 - 0.1]) {
                expect(stem.isPointInStroke(new DOMPoint(edge - direction * inset, center - direction * 7))).to.equal(true);
            }
        });
    });
});
