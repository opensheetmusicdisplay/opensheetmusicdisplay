import { expect } from "vitest";
import { TestUtils } from "../../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";

describe("Drum noteheads", (): void => {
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

    async function render(notes: string, clef: string = "percussion"): Promise<void> {
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
            <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
            <part id="P1"><measure number="1"><attributes><divisions>2</divisions>
            <time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>${clef}</sign><line>2</line></clef></attributes>
            ${notes}</measure></part></score-partwise>`);
        osmd.render();
    }

    function drum(step: string, cue: boolean, chord: boolean, shape: string = "normal", octave: number = 4): string {
        return `<note>${chord ? "<chord/>" : ""}<unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched>
            <duration>2</duration><type${cue ? ' size="cue"' : ""}>quarter</type><stem>up</stem><notehead>${shape}</notehead></note>`;
    }

    it("scales only the cue head at either end of a chord", async (): Promise<void> => {
        await render(drum("E", true, false) + drum("B", false, true) + drum("E", false, false) + drum("B", true, true));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-notehead");
        expect(heads.length).to.equal(4);
        for (const i of [0, 2]) {
            const a: SVGRect = heads[i].getBBox();
            const b: SVGRect = heads[i + 1].getBBox();
            expect(Math.min(a.width, b.width) / Math.max(a.width, b.width)).to.be.closeTo(0.66, 0.01);
            expect(a.x + a.width).to.be.closeTo(b.x + b.width, 0.1);
        }
    });

    it("joins both stems to the short sides of a two-space filled slash", async (): Promise<void> => {
        const slash: string = drum("E", false, false, "slash");
        await render(slash + slash.replace("<stem>up", "<stem>down"));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-notehead");
        const stems: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-stem");
        for (const i of [0, 1]) {
            const head: SVGRect = heads[i].getBBox();
            const base: DOMPoint = stems[i].getPointAtLength(0);
            expect(head.height).to.be.closeTo(20, 0.1);
            expect(base.x).to.be.closeTo(i === 0 ? head.x + head.width - 0.75 : head.x + 0.75, 0.1);
            expect(base.y).to.be.closeTo(i === 0 ? head.y + 6 : head.y + head.height - 6, 0.1);
        }
    });

    it("aligns a full-size slash in a chord with the up stem", async (): Promise<void> => {
        await render(drum("E", false, false) + drum("B", false, true, "slash"));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-notehead");
        const slash: SVGRect = heads[1].getBBox();
        const stem: SVGGraphicsElement = div.querySelector(".vf-stem");
        expect(slash.width).to.be.closeTo(15, 0.1);
        expect(slash.x + slash.width).to.be.closeTo(stem.getBBox().x + 0.75, 0.1);
    });

    it("extends the stroke past both edges of a slashed head and colors it with the glyph", async (): Promise<void> => {
        await render(drum("E", false, false, "slashed"));
        const paths: NodeListOf<SVGPathElement> = div.querySelectorAll(".vf-notehead path");
        expect(paths.length).to.equal(2);
        const head: SVGRect = paths[0].getBBox();
        const stroke: SVGRect = paths[1].getBBox();
        expect(stroke.x).to.be.lessThan(head.x - head.width * 0.25);
        expect(stroke.x + stroke.width).to.be.greaterThan(head.x + head.width * 1.25);
        osmd.GraphicSheet.MeasureList[0][0].staffEntries[0].graphicalVoiceEntries[0].notes[0].setColor("#ff0000", {});
        expect(paths[0].getAttribute("fill")).to.equal("#ff0000");
        expect(paths[1].getAttribute("fill")).to.equal("none");
        expect(paths[1].getAttribute("stroke")).to.equal("#ff0000");
    });

    it("sizes accidentals and dots by their own head in a mixed chord", async (): Promise<void> => {
        async function widths(lowCue: boolean, highCue: boolean): Promise<number[]> {
            const cue: string = ' size="cue"';
            await render(`<note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>3</duration>
                <type${lowCue ? cue : ""}>quarter</type><dot/><accidental>sharp</accidental><stem>up</stem></note>
                <note><chord/><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>3</duration>
                <type${highCue ? cue : ""}>quarter</type><dot/><accidental>flat</accidental><stem>up</stem></note>`, "G");
            const paths: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-modifiers path");
            expect(paths.length).to.equal(4);
            return Array.from(paths, (path: SVGGraphicsElement): number => path.getBBox().width);
        }

        // Sharp, flat and their two dots, in key order.
        const regular: number[] = await widths(false, false);
        const cueWidths: number[] = await widths(true, true);
        for (const lowCue of [true, false]) {
            const mixed: number[] = await widths(lowCue, !lowCue);
            for (let i: number = 0; i < mixed.length; i++) {
                expect(cueWidths[i]).to.be.lessThan(regular[i]);
                expect(mixed[i]).to.be.closeTo((i % 2 === 0) === lowCue ? cueWidths[i] : regular[i], 0.05);
            }
        }
    });

    it("keeps an inverted triangle cue head on its side of the stem", async (): Promise<void> => {
        await render(drum("E", false, false, "inverted triangle") + drum("C", true, true, "inverted triangle", 5));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-notehead");
        const cue: SVGRect = heads[1].getBBox();
        const stem: SVGGraphicsElement = div.querySelector(".vf-stem");
        expect(cue.x + cue.width).to.be.closeTo(stem.getBBox().x, 0.75);
    });

    it("does not shrink the cue head of a grace chord twice", async (): Promise<void> => {
        function grace(note: string): string {
            return note.replace("<note>", "<note><grace/>").replace("<duration>2</duration>", "").replace("quarter", "eighth");
        }
        await render(grace(drum("E", false, false)) + grace(drum("B", true, true)) + drum("E", false, false));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-modifiers .vf-notehead");
        expect(heads.length).to.equal(2);
        expect(heads[0].getBBox().width).to.be.closeTo(heads[1].getBBox().width, 0.01);
    });

    it("scales a cue slash towards the stem both alone and in a chord", async (): Promise<void> => {
        await render(drum("E", true, false, "slash") + drum("E", false, false) + drum("B", true, true, "slash"));
        const heads: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-notehead");
        const stems: NodeListOf<SVGGraphicsElement> = div.querySelectorAll(".vf-stem");
        for (const i of [0, 1]) {
            const slash: SVGRect = heads[2 * i].getBBox();
            expect(slash.width).to.be.closeTo(15 * 0.66, 0.1);
            expect(slash.x + slash.width).to.be.closeTo(stems[i].getBBox().x + 0.75, 0.1);
        }
    });
});
