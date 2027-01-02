import { GraphicalMeasure } from "../GraphicalMeasure";
import { EngravingRules } from "../EngravingRules";
import { SourceStaffEntry } from "../../VoiceData/SourceStaffEntry";
import { Staff } from "../../VoiceData/Staff";
import { Voice } from "../../VoiceData/Voice";
import { StemDirectionType, VoiceEntry } from "../../VoiceData/VoiceEntry";

/** Voice roles for automatic rest placement, computed once per staff and measure during layout. */
export class RestVoicePlacement {
    public readonly upperVoice: Voice;
    private readonly crossingFromAbove: Map<Voice, boolean> = new Map();

    constructor(measure: GraphicalMeasure) {
        const staff: Staff = measure.ParentStaff;
        const local: Voice[] = [];
        const rules: EngravingRules = measure.parentSourceMeasure.Rules;
        for (const voice of new Set(staff.Voices)) {
            if (!rules.HiddenVoicesKeepLayout && voice.isHiddenInShownInstrument()) {
                continue;
            }
            const staves: Staff[] = staff.ParentInstrument.Staves.filter((candidate: Staff) => candidate.Voices.includes(voice));
            if (staves.length > 1) {
                const home: Staff = this.mainStaff(voice, staves, measure);
                if (home && home !== staff) {
                    this.crossingFromAbove.set(voice, home.idInMusicSheet < staff.idInMusicSheet);
                    continue;
                }
            }
            local.push(voice);
        }
        // Without unambiguous stems use the lowest local voice number, independent of XML order.
        local.sort((a: Voice, b: Voice) => a.VoiceId - b.VoiceId);
        this.upperVoice = local[0];
        if (rules.SetWantedStemDirectionByXml && local.length === 2 &&
            this.uniformStem(measure, local[0]) === StemDirectionType.Down &&
            this.uniformStem(measure, local[1]) === StemDirectionType.Up) {
            this.upperVoice = local[1];
        }
    }

    /** Only consistent written stems on visible pitched notes establish the direction of a voice. */
    private uniformStem(measure: GraphicalMeasure, voice: Voice): StemDirectionType {
        let stem: StemDirectionType = StemDirectionType.Undefined;
        for (const entry of measure.staffEntries) {
            for (const gve of entry.graphicalVoiceEntries) {
                const ve: VoiceEntry = gve.parentVoiceEntry;
                if (ve.ParentVoice !== voice || ve.IsGrace || !gve.notes.some(note => !note.sourceNote.isRest() && note.sourceNote.isVisible())) {
                    continue;
                }
                const direction: StemDirectionType = ve.StemDirectionXml;
                if (direction !== StemDirectionType.Up && direction !== StemDirectionType.Down) {
                    continue;
                }
                if (stem !== StemDirectionType.Undefined && stem !== direction) {
                    return StemDirectionType.Undefined;
                }
                stem = direction;
            }
        }
        return stem;
    }

    /** The first note can be a crossing. Only a majority of the measure's entries establishes a home staff. */
    private mainStaff(voice: Voice, staves: Staff[], measure: GraphicalMeasure): Staff {
        const counts: Map<Staff, number> = new Map();
        let total: number = 0;
        for (const container of measure.parentSourceMeasure.VerticalSourceStaffEntryContainers) {
            for (const staff of staves) {
                const entry: SourceStaffEntry = container.StaffEntries[staff.idInMusicSheet];
                if (entry?.VoiceEntries.some((ve: VoiceEntry) => ve.ParentVoice === voice && !ve.IsGrace)) {
                    counts.set(staff, (counts.get(staff) ?? 0) + 1);
                    total++;
                }
            }
        }
        return staves.find((staff: Staff) => counts.get(staff) > total / 2);
    }

    /** Do not push a rest past a crossing note towards the staff the note came from. */
    public movesTowardsOtherStaff(rest: Voice, other: Voice): boolean {
        return this.crossingFromAbove.get(other) === (rest === this.upperVoice);
    }
}
