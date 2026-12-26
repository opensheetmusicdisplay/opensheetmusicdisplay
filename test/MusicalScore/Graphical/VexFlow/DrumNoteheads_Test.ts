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

    async function render(notes: string): Promise<void> {
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
            <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
            <part id="P1"><measure number="1"><attributes><divisions>2</divisions>
            <time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>percussion</sign><line>2</line></clef></attributes>
            ${notes}</measure></part></score-partwise>`);
        osmd.render();
    }

    function drum(step: string, cue: boolean, chord: boolean, shape: string = "normal"): string {
        return `<note>${chord ? "<chord/>" : ""}<unpitched><display-step>${step}</display-step><display-octave>4</display-octave></unpitched>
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

    it("keeps a filled slash within one and a half staff spaces", async (): Promise<void> => {
        await render(drum("E", false, false, "slash"));
        const head: SVGGraphicsElement = div.querySelector(".vf-notehead");
        const stem: SVGGraphicsElement = div.querySelector(".vf-stem");
        expect(head.getBBox().height).to.be.closeTo(15, 0.1);
        expect(head.getBBox().x + head.getBBox().width).to.be.closeTo(stem.getBBox().x + 0.75, 0.1);
    });

    it("adds a diagonal stroke to a slashed head", async (): Promise<void> => {
        await render(drum("E", false, false, "slashed"));
        expect(div.querySelectorAll(".vf-notehead path").length).to.equal(2);
    });
});
