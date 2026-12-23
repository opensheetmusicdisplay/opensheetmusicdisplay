import {StaffLine} from "./StaffLine";
import {Instrument} from "../Instrument";
import {BoundingBox} from "./BoundingBox";
import {Fraction} from "../../Common/DataObjects/Fraction";
import {SourceMeasure} from "../VoiceData/SourceMeasure";
import {GroupSymbol, InstrumentalGroup} from "../InstrumentalGroup";
import {TextAlignmentEnum} from "../../Common/Enums/TextAlignment";
import {GraphicalMusicPage} from "./GraphicalMusicPage";
import {GraphicalLabel} from "./GraphicalLabel";
import {GraphicalMeasure} from "./GraphicalMeasure";
import {GraphicalObject} from "./GraphicalObject";
import {EngravingRules} from "./EngravingRules";
import {PointF2D} from "../../Common/DataObjects/PointF2D";
import {GraphicalStaffEntry} from "./GraphicalStaffEntry";
import {SystemLinesEnum} from "./SystemLinesEnum";
import { Dictionary } from "typescript-collections";
import {GraphicalComment} from "./GraphicalComment";
import {GraphicalMarkedArea} from "./GraphicalMarkedArea";
import {SystemLine} from "./SystemLine";
import {SystemLinePosition} from "./SystemLinePosition";
import {Staff} from "../VoiceData/Staff";
import { Label } from "../Label";

/** Which labels [[MusicSystem.createMusicSystemLabel]] creates left of a system's staves. */
export enum SystemLabelsEnum {
    /** The part and part-group names on the first system, their abbreviations on later systems. */
    Default,
    /** On the first system, the part and part-group names on two lines where that makes them narrower, e.g. "Clarinet" / "in B♭". */
    NamesOnTwoLines,
    /** The part and part-group abbreviations, on the first system also for a single staff. */
    Abbreviations,
    /** No labels. */
    None,
}

/**
 * A MusicSystem contains the [[StaffLine]]s for all instruments, until a line break
 */
export abstract class MusicSystem extends GraphicalObject {
    public needsToBeRedrawn: boolean = true;
    public rules: EngravingRules;
    protected parent: GraphicalMusicPage;
    protected id: number;
    protected staffLines: StaffLine[] = [];
    protected graphicalMeasures: GraphicalMeasure[][] = [];
    /** Dictionary of (Instruments and) labels.
     * note that the key needs to be unique, GraphicalLabel is not unique yet.
     * That is why the labels are labels.values() and not labels.keys().
     */
    protected labels: Dictionary<Instrument, GraphicalLabel> = new Dictionary<Instrument, GraphicalLabel>();
    protected groupLabels: Map<InstrumentalGroup, GraphicalLabel> = new Map<InstrumentalGroup, GraphicalLabel>();
    protected measureNumberLabels: GraphicalLabel[] = [];
    protected maxLabelLength: number;
    protected objectsToRedraw: [object[], object][] = [];
    protected instrumentBrackets: GraphicalObject[] = [];
    protected groupBrackets: GraphicalObject[] = [];
    protected graphicalMarkedAreas: GraphicalMarkedArea[] = [];
    protected graphicalComments: GraphicalComment[] = [];
    protected systemLines: SystemLine[] = [];
    public breaksPage: boolean = false;

    constructor(id: number) {
        super();
        this.id = id;
        this.boundingBox = new BoundingBox(this);
        this.maxLabelLength = 0.0;
    }

    /** Where cursor and selection lines end, relative to the system: 4 units times the last staff's scale below its top line.
     *  At scale 1 that is the 4 units used before, whatever EngravingRules.StaffHeight is and however many lines the staff has.
     */
    public getCursorLineBottom(): number {
        const lastStaffLine: StaffLine = this.StaffLines[this.StaffLines.length - 1];
        return lastStaffLine.PositionAndShape.RelativePosition.y + 4 * lastStaffLine.Scale;
    }

    public get Parent(): GraphicalMusicPage {
        return this.parent;
    }

    public set Parent(value: GraphicalMusicPage) {
        // remove from old page
        if (this.parent) {
            const index: number = this.parent.MusicSystems.indexOf(this, 0);
            if (index > -1) {
                this.parent.MusicSystems.splice(index, 1);
            }
        }

        this.parent = value;
        this.boundingBox.Parent = value.PositionAndShape;
    }

    public get NextSystem(): MusicSystem {
        const idxInParent: number = this.Parent.MusicSystems.indexOf(this);
        return idxInParent !== this.Parent.MusicSystems.length ? this.Parent.MusicSystems[idxInParent + 1] : undefined;
    }

    public get StaffLines(): StaffLine[] {
        return this.staffLines;
    }
    public set StaffLines(value: StaffLine[]) {
        this.staffLines = value;
    }

    public get GraphicalMeasures(): GraphicalMeasure[][] {
        return this.graphicalMeasures;
    }

    public get MeasureNumberLabels(): GraphicalLabel[] {
        return this.measureNumberLabels;
    }

    public get Labels(): GraphicalLabel[] {
        return [...this.groupLabels.values(), ...this.labels.values()];
    }

    public get ObjectsToRedraw(): [object[], object][] {
        return this.objectsToRedraw;
    }

    public get InstrumentBrackets(): GraphicalObject[] {
        return this.instrumentBrackets;
    }

    public get GroupBrackets(): GraphicalObject[] {
        return this.groupBrackets;
    }

    public get GraphicalMarkedAreas(): GraphicalMarkedArea[] {
        return this.graphicalMarkedAreas;
    }

    public get GraphicalComments(): GraphicalComment[] {
        return this.graphicalComments;
    }

    public get SystemLines(): SystemLine[] {
        return this.systemLines;
    }

    public get Id(): number {
        return this.id;
    }

    public get MaxLabelLength(): number {
        return this.maxLabelLength;
    }

    /**
     * Create the left vertical Line connecting all staves of the [[MusicSystem]].
     * @param lineWidth
     * @param systemLabelsRightMargin
     */
    public createSystemLeftLine(lineWidth: number, systemLabelsRightMargin: number, isFirstSystem: boolean): void {
        let xPosition: number = -lineWidth / 2;
        if (isFirstSystem) {
            xPosition = this.maxLabelLength + systemLabelsRightMargin - lineWidth / 2;
        }
        const top: GraphicalMeasure = this.staffLines[0].Measures[0];
        let bottom: GraphicalMeasure = undefined;
        if (this.staffLines.length > 1) {
            bottom = this.staffLines[this.staffLines.length - 1].Measures[0];
        }
        const leftSystemLine: SystemLine = this.createSystemLine(xPosition, lineWidth, SystemLinesEnum.SingleThin,
                                                                 SystemLinePosition.MeasureBegin, this, top, bottom);
        this.SystemLines.push(leftSystemLine);
        leftSystemLine.PositionAndShape.RelativePosition = new PointF2D(xPosition, 0);
        leftSystemLine.PositionAndShape.BorderLeft = 0;
        leftSystemLine.PositionAndShape.BorderRight = lineWidth;
        leftSystemLine.PositionAndShape.BorderTop = leftSystemLine.PositionAndShape.Parent.BorderTop;
        leftSystemLine.PositionAndShape.BorderBottom = leftSystemLine.PositionAndShape.Parent.BorderBottom;
        // TODO this is arguably still too large for the systemline bbox, but at least not larger than the MusicSystem anymore.
        //   see https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/issues/1245
        this.createLinesForSystemLine(leftSystemLine);
    }

    /**
     * Create the vertical Lines after the End of all [[StaffLine]]'s Measures
     * @param xPosition
     * @param lineWidth
     * @param lineType
     * @param linePosition indicates if the line belongs to start or end of measure
     * @param measureIndex the measure index within the staffline
     * @param measure
     */
    public createVerticalLineForMeasure(xPosition: number, lineWidth: number, lineType: SystemLinesEnum, linePosition: SystemLinePosition,
                                        measureIndex: number, measure: GraphicalMeasure): void {
        //return; // TODO check why there's a bold line here for the double barline sample
        const staffLine: StaffLine = measure.ParentStaffLine;
        const staffLineRelative: PointF2D = new PointF2D(staffLine.PositionAndShape.RelativePosition.x,
                                                         staffLine.PositionAndShape.RelativePosition.y);
        const staves: Staff[] = staffLine.ParentStaff.ParentInstrument.Staves;
        // the line is created once per instrument, from its top staff line down to its bottom one. A hidden staff has no
        //   staff line, so with the first staff hidden (e.g. "left hand only") the top one is the first visible staff's.
        const topStaff: Staff = staves.find((staff: Staff) => staff?.Visible);
        if (staffLine.ParentStaff === topStaff) {
            let bottomMeasure: GraphicalMeasure = undefined;
            if (staves.length > 1) {
                bottomMeasure = this.getBottomStaffLine(staffLine).Measures[measureIndex];
            }
            const singleVerticalLineAfterMeasure: SystemLine = this.createSystemLine(xPosition, lineWidth, lineType,
                                                                                     linePosition, this, measure, bottomMeasure);
            const systemXPosition: number = staffLineRelative.x + xPosition;
            singleVerticalLineAfterMeasure.PositionAndShape.RelativePosition = new PointF2D(systemXPosition, 0);
            singleVerticalLineAfterMeasure.PositionAndShape.BorderLeft = 0;
            singleVerticalLineAfterMeasure.PositionAndShape.BorderRight = lineWidth;
            this.SystemLines.push(singleVerticalLineAfterMeasure);
        }
    }

    /**
     * Set the y-Positions of all the system lines in the system and creates the graphical Lines and dots within.
     * @param rules
     */
    public setYPositionsToVerticalLineObjectsAndCreateLines(rules: EngravingRules): void {
        // empty
    }

    public calculateBorders(rules: EngravingRules): void {
        // empty
    }

    public alignBeginInstructions(): void {
        // empty
    }

    public GetLeftBorderAbsoluteXPosition(): number {
        return this.StaffLines[0].PositionAndShape.AbsolutePosition.x + this.StaffLines[0].Measures[0].beginInstructionsWidth;
    }

    public GetRightBorderAbsoluteXPosition(): number {
        return this.StaffLines[0].PositionAndShape.AbsolutePosition.x + this.StaffLines[0].StaffLines[0].End.x;
    }

    public AddGraphicalMeasures(graphicalMeasures: GraphicalMeasure[]): void {
        for (let idx: number = 0, len: number = graphicalMeasures.length; idx < len; ++idx) {
            const graphicalMeasure: GraphicalMeasure = graphicalMeasures[idx];
            graphicalMeasure.ParentMusicSystem = this;
        }
        this.graphicalMeasures.push(graphicalMeasures);
    }

    public GetSystemsFirstTimeStamp(): Fraction {
        return this.graphicalMeasures[0][0].parentSourceMeasure.AbsoluteTimestamp;
    }

    public GetSystemsLastTimeStamp(): Fraction {
        const m: SourceMeasure = this.graphicalMeasures[this.graphicalMeasures.length - 1][0].parentSourceMeasure;
        return Fraction.plus(m.AbsoluteTimestamp, m.Duration);
    }

    /**
     * Create an InstrumentBracket for each multiStave Instrument.
     * @param instruments
     * @param staffHeight
     */
    public createInstrumentBrackets(instruments: Instrument[], staffHeight: number): void {
        for (let idx: number = 0, len: number = instruments.length; idx < len; ++idx) {
            const instrument: Instrument = instruments[idx];
            if (instrument.Staves.length > 1) {
                let firstStaffLine: StaffLine = undefined, lastStaffLine: StaffLine = undefined;
                for (let idx2: number = 0, len2: number = this.staffLines.length; idx2 < len2; ++idx2) {
                    const staffLine: StaffLine = this.staffLines[idx2];
                    if (staffLine.ParentStaff === instrument.Staves[0] && staffLine.ParentStaff.Visible) {
                        firstStaffLine = staffLine;
                    }
                    if (staffLine.ParentStaff === instrument.Staves[instrument.Staves.length - 1] && staffLine.ParentStaff.Visible) {
                        lastStaffLine = staffLine;
                    }
                }
                if (firstStaffLine && lastStaffLine) {
                    this.createInstrumentBracket(firstStaffLine, lastStaffLine);
                }
            }
        }
    }

    /**
     * Create a GroupBracket for each [[InstrumentalGroup]] with a group symbol (MusicXML group-symbol: a group without one
     * draws nothing), and for the groups nested in it, which stand a column further left (EngravingRules.GroupBracketColumnDistance).
     * @param instrumentGroups
     * @param staffHeight
     * @param column the column of the brackets, left of the staves: 0 beside the staves, 1 for the groups nested in a bracketed
     *   group, and so on (the brackets drawn around the groups)
     */
    public createGroupBrackets(instrumentGroups: InstrumentalGroup[], staffHeight: number, column: number): void {
        for (let idx: number = 0, len: number = instrumentGroups.length; idx < len; ++idx) {
            const instrumentGroup: InstrumentalGroup = instrumentGroups[idx];
            if (instrumentGroup.InstrumentalGroups.length < 1) {
                continue;
            }
            const staffLines: [StaffLine, StaffLine] = instrumentGroup.GroupSymbol !== GroupSymbol.None ?
                this.groupBracketStaffLines(instrumentGroup) : undefined;
            if (staffLines) {
                this.createGroupBracket(staffLines[0], staffLines[1], column, instrumentGroup.GroupSymbol);
            }
            this.createGroupBrackets(instrumentGroup.InstrumentalGroups, staffHeight, staffLines ? column + 1 : column);
        }
    }

    /**
     * The first and last staffline of a group's bracket in the system, or undefined if the group has no visible part:
     * a part-group groups whole parts, so the bracket reaches from the first staff of its first part to the last staff of its
     * last part (e.g. both staves of a piano that ends the group), among the system's stafflines (the visible staves).
     */
    private groupBracketStaffLines(instrumentGroup: InstrumentalGroup): [StaffLine, StaffLine] {
        const instrument1: Instrument = this.findFirstVisibleInstrumentInInstrumentalGroup(instrumentGroup);
        const instrument2: Instrument = this.findLastVisibleInstrumentInInstrumentalGroup(instrumentGroup);
        if (!instrument1 || !instrument2) {
            return undefined;
        }
        let firstStaffLine: StaffLine = undefined;
        let lastStaffLine: StaffLine = undefined;
        for (let idx2: number = 0, len2: number = this.staffLines.length; idx2 < len2; ++idx2) {
            const staffLine: StaffLine = this.staffLines[idx2];
            if (!firstStaffLine && staffLine.ParentStaff.ParentInstrument === instrument1) {
                firstStaffLine = staffLine;
            }
            if (staffLine.ParentStaff.ParentInstrument === instrument2) {
                lastStaffLine = staffLine;
            }
        }
        return firstStaffLine && lastStaffLine ? [firstStaffLine, lastStaffLine] : undefined;
    }

    /**
     * Create the system's labels left of its staves: the part names on the first system, the part abbreviations on later
     * systems, and the names or abbreviations of part groups. Labels created before are replaced.
     * @param instrumentLabelTextHeight
     * @param systemLabelsRightMargin
     * @param labelMarginBorderFactor
     * @param isFirstSystem
     * @param labelsType other labels than the default ones, e.g. when the part names leave the system's measures too little
     *   room (see EngravingRules.FitPartLabelsToMeasures)
     */
    public createMusicSystemLabel(  instrumentLabelTextHeight: number, systemLabelsRightMargin: number,
                                    labelMarginBorderFactor: number, isFirstSystem: boolean = false,
                                    labelsType: SystemLabelsEnum = SystemLabelsEnum.Default): void {
        this.removeLabels();
        if (labelsType === SystemLabelsEnum.None) {
            this.updateMusicSystemStaffLineXPosition(0);
            return;
        }
        const useNames: boolean = isFirstSystem && labelsType !== SystemLabelsEnum.Abbreviations;
        const namesOnTwoLines: boolean = useNames && labelsType === SystemLabelsEnum.NamesOnTwoLines;

        const originalSystemLabelsRightMargin: number = systemLabelsRightMargin;
        const groupLabelsByDepth: GraphicalLabel[][] = [];
        const groups: InstrumentalGroup[] = this.staffLines[0]?.ParentStaff.ParentInstrument.GetMusicSheet.InstrumentalGroups ?? [];
        this.createGroupLabels(groups, 0, useNames, namesOnTwoLines, instrumentLabelTextHeight, groupLabelsByDepth);
        for (let idx: number = 0, len: number = this.staffLines.length; idx < len; ++idx) {
            const instrument: Instrument = this.staffLines[idx].ParentStaff.ParentInstrument;
            let instrNameLabel: Label;
            if (useNames) {
                instrNameLabel = instrument.NameLabel;
                if (!this.rules.RenderPartNames || !instrNameLabel?.print || !instrNameLabel.text?.trim()) {
                    instrNameLabel = new Label("", instrument.NameLabel.textAlignment, instrument.NameLabel.font);
                    systemLabelsRightMargin = 0; // might affect lyricist/tempo placement. but without this there's still some extra x-spacing.
                } else if (namesOnTwoLines) {
                    const text: string = this.textOnTwoLines(instrNameLabel.text, instrNameLabel, instrumentLabelTextHeight);
                    instrNameLabel = Object.assign(new Label(), instrNameLabel, { text: text });
                }
            } else {
                if (!this.rules.RenderPartAbbreviations || !this.rules.RenderPartNames // don't render abbreviations if we don't render part names
                    // a later system with one staff shows no abbreviation by default (the first system shows the name
                    //   there, or the abbreviation if the name leaves its measures too little room)
                    || (!isFirstSystem && this.staffLines.length === 1 && !this.rules.RenderPartAbbreviationsForSingleStaff)) {
                    this.updateMusicSystemStaffLineXPosition(0); // e.g. after part names that left too little room
                    return;
                }
                if (!instrument.PartAbbreviation?.trim() || !instrument.PartAbbreviationPrintObject) {
                    // no abbreviation to show for this part: no label, but the other parts still get theirs
                    systemLabelsRightMargin = 0; // restored below if another part's label takes space
                    continue;
                }
                const labelText: string = instrument.PartAbbreviation;
                // const labelText: string = instrument.NameLabel.text[0] + ".";
                instrNameLabel = new Label(labelText, instrument.NameLabel.textAlignment, instrument.NameLabel.font);
            }
            if (instrument?.NameLabel?.print) {
                const graphicalLabel: GraphicalLabel = new GraphicalLabel(
                    instrNameLabel, instrumentLabelTextHeight, TextAlignmentEnum.LeftCenter, this.rules, this.boundingBox
                );
                graphicalLabel.SVGClass = useNames ? "osmd-part-name" : "osmd-part-abbreviation";
                graphicalLabel.setLabelPositionAndShapeBorders();
                this.labels.setValue(instrument, graphicalLabel);
                // X is set after all group and part label widths are known; Y is set after staff spacing.
            } else {
                systemLabelsRightMargin = 0;
            }
        }

        // Group labels and part labels occupy separate columns; their combined width reserves system space.
        let labelX: number = 0;
        let hasPreviousColumn: boolean = false;
        for (const groupLabels of groupLabelsByDepth) {
            if (!groupLabels?.length) {
                continue;
            }
            if (hasPreviousColumn) {
                labelX += originalSystemLabelsRightMargin;
            }
            let columnWidth: number = 0;
            for (const label of groupLabels) {
                label.PositionAndShape.RelativePosition = new PointF2D(labelX, 0);
                columnWidth = Math.max(columnWidth, label.PositionAndShape.Size.width);
            }
            labelX += columnWidth;
            hasPreviousColumn = true;
        }
        // Only the labels of parts in a named group start after the group columns, so a group name takes room only
        //   beside its own parts (e.g. "Horns in F" before "1 2" fits within the width of "Bass Clarinet in Bb").
        const groupedPartX: number = hasPreviousColumn ? labelX + originalSystemLabelsRightMargin : 0;
        const labeledGroups: InstrumentalGroup[] = Array.from(this.groupLabels.keys());
        this.maxLabelLength = labelX;
        this.labels.forEach((instrument: Instrument, label: GraphicalLabel): void => {
            if (!label.Label.print || !label.Label.text?.trim()) {
                return;
            }
            const x: number = labeledGroups.some((group: InstrumentalGroup): boolean => this.instrumentBelongsToGroup(instrument, group))
                ? groupedPartX : 0;
            label.PositionAndShape.RelativePosition = new PointF2D(x, 0);
            this.maxLabelLength = Math.max(this.maxLabelLength, x + label.PositionAndShape.Size.width);
        });
        if (this.maxLabelLength > 0) {
            systemLabelsRightMargin = originalSystemLabelsRightMargin;
            // the labels keep from a bracket or brace standing further left than a part brace the distance they keep from one
            this.maxLabelLength += this.groupBracketsReachBeyondPartBrace();
        }
        this.updateMusicSystemStaffLineXPosition(systemLabelsRightMargin);
    }

    /** Removes the system's part and part-group labels, also from its bounding box. */
    private removeLabels(): void {
        const children: BoundingBox[] = this.boundingBox.ChildElements;
        for (const label of this.Labels) {
            const index: number = children.indexOf(label.PositionAndShape);
            if (index > -1) {
                children.splice(index, 1);
            }
        }
        this.labels.clear();
        this.groupLabels.clear();
        this.maxLabelLength = 0;
    }

    /**
     * Splits a label's text onto two lines at the space that makes the wider line narrowest, e.g. "Clarinet in B♭" into
     * "Clarinet" and "in B♭". Returns the text unchanged if no split makes it narrower (one word, or several lines already).
     * @param text the text to split
     * @param label the label whose font the lines are measured in
     * @param textHeight the font height
     */
    private textOnTwoLines(text: string, label: Label, textHeight: number): string {
        const words: string[] = text.trim().split(/\s+/);
        if (words.length < 2 || /[\n\r]/.test(text)) {
            return text;
        }
        const lineWidth: (line: string) => number = (line: string): number => textHeight *
            this.rules.TextMeasurer.computeTextWidthToHeightRatio(line, label.font, label.fontStyle, label.fontFamily);
        let result: string = text;
        let resultWidth: number = lineWidth(text.trim());
        for (let i: number = 1; i < words.length; i++) {
            const lines: string[] = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
            const width: number = Math.max(lineWidth(lines[0]), lineWidth(lines[1]));
            if (width < resultWidth) {
                resultWidth = width;
                result = lines.join("\n");
            }
        }
        return result;
    }

    private createGroupLabels(groups: InstrumentalGroup[], depth: number, useNames: boolean, namesOnTwoLines: boolean,
                              textHeight: number, byDepth: GraphicalLabel[][]): void {
        if (!this.rules.RenderPartGroupNames) {
            return;
        }
        for (const group of groups) {
            if (group instanceof Instrument) {
                continue;
            }
            const text: string = useNames ? group.Name : group.Abbreviation;
            const print: boolean = useNames ? group.PrintName && this.rules.RenderPartNames
                : group.PrintAbbreviation && this.rules.RenderPartNames && this.rules.RenderPartAbbreviations
                    && (this.staffLines.length !== 1 || this.rules.RenderPartAbbreviationsForSingleStaff);
            if (print && text?.trim() && this.staffLinesForGroup(group).length > 0) {
                const groupLabel: Label = new Label(text);
                if (namesOnTwoLines) {
                    groupLabel.text = this.textOnTwoLines(text, groupLabel, textHeight);
                }
                const label: GraphicalLabel = new GraphicalLabel(
                    groupLabel, textHeight, TextAlignmentEnum.LeftCenter, this.rules, this.boundingBox
                );
                label.SVGClass = useNames ? "osmd-part-group-name" : "osmd-part-group-abbreviation";
                label.setLabelPositionAndShapeBorders();
                this.groupLabels.set(group, label);
                if (!byDepth[depth]) {
                    byDepth[depth] = [];
                }
                byDepth[depth].push(label);
            }
            this.createGroupLabels(group.InstrumentalGroups, depth + 1, useNames, namesOnTwoLines, textHeight, byDepth);
        }
    }

    private instrumentBelongsToGroup(instrument: Instrument, group: InstrumentalGroup): boolean {
        let parent: InstrumentalGroup = instrument.Parent;
        while (parent) {
            if (parent === group) {
                return true;
            }
            parent = parent.Parent;
        }
        return false;
    }

    private staffLinesForGroup(group: InstrumentalGroup): StaffLine[] {
        return this.staffLines.filter((line: StaffLine): boolean =>
            this.instrumentBelongsToGroup(line.ParentStaff.ParentInstrument, group));
    }

    /**
     * Set the Y-Positions for the MusicSystem's Labels.
     * A label moves down by half of what the last staff's height gains from its scale, exactly 0 at scale 1.
     * With two staves of StaffHeight 4, that centres it on the brace, whichever staff is scaled.
     */
    public setMusicSystemLabelsYPosition(): void {
        this.groupLabels.forEach((value: GraphicalLabel, key: InstrumentalGroup): void => {
            const lines: StaffLine[] = this.staffLinesForGroup(key);
            if (lines.length > 0) {
                const firstY: number = lines[0].PositionAndShape.RelativePosition.y;
                const lastLine: StaffLine = lines[lines.length - 1];
                const lastY: number = lastLine.PositionAndShape.RelativePosition.y;
                value.PositionAndShape.RelativePosition = new PointF2D(
                    value.PositionAndShape.RelativePosition.x, (firstY + lastY) / 2 + 2.0 + (lastLine.RulesStaffHeight - this.rules.StaffHeight) / 2);
            }
        });
        this.labels.forEach((key: Instrument, value: GraphicalLabel): void => {
            let ypositionSum: number = 0;
            let staffCounter: number = 0;
            let lastLine: StaffLine;
            for (let i: number = 0; i < this.staffLines.length; i++) {
                if (this.staffLines[i].ParentStaff.ParentInstrument === key) {
                    for (let j: number = i; j < this.staffLines.length; j++) {
                        const staffLine: StaffLine = this.staffLines[j];
                        if (staffLine.ParentStaff.ParentInstrument !== key) {
                            break;
                        }
                        ypositionSum += staffLine.PositionAndShape.RelativePosition.y;
                        staffCounter++;
                        lastLine = staffLine;
                    }
                    break;
                }
            }
            if (staffCounter > 0) {
                value.PositionAndShape.RelativePosition = new PointF2D(
                    value.PositionAndShape.RelativePosition.x, ypositionSum / staffCounter + 2.0 + (lastLine.RulesStaffHeight - this.rules.StaffHeight) / 2);
            }
        });
    }

    /**
     * Check if two "adjacent" StaffLines have BOTH a StaffEntry with a StaffEntryLink.
     * This is needed for the y-spacing algorithm.
     * @returns {boolean}
     */
    public checkStaffEntriesForStaffEntryLink(): boolean {
        let first: boolean = false;
        let second: boolean = false;
        for (let i: number = 0; i < this.staffLines.length - 1; i++) {
            for (let idx: number = 0, len: number = this.staffLines[i].Measures.length; idx < len; ++idx) {
                const measure: GraphicalMeasure = this.staffLines[i].Measures[idx];
                for (let idx2: number = 0, len2: number = measure.staffEntries.length; idx2 < len2; ++idx2) {
                    const staffEntry: GraphicalStaffEntry = measure.staffEntries[idx2];
                    if (staffEntry.sourceStaffEntry.Link) {
                        first = true;
                    }
                }
            }
            for (let idx: number = 0, len: number = this.staffLines[i + 1].Measures.length; idx < len; ++idx) {
                const measure: GraphicalMeasure = this.staffLines[i + 1].Measures[idx];
                for (let idx2: number = 0, len2: number = measure.staffEntries.length; idx2 < len2; ++idx2) {
                    const staffEntry: GraphicalStaffEntry = measure.staffEntries[idx2];
                    if (staffEntry.sourceStaffEntry.Link) {
                        second = true;
                    }
                }
            }
        }
        if (first && second) {
            return true;
        }
        return false;
    }

    public getBottomStaffLine(topStaffLine: StaffLine): StaffLine {
        const staves: Staff[] = topStaffLine.ParentStaff.ParentInstrument.Staves;
        let lastStaff: Staff;
        for (let i: number = staves.length - 1; i >= 0; i--) {
            if (staves[i]?.Visible) {
                lastStaff = staves[i];
                break;
            }
        }
        for (const line of topStaffLine.ParentMusicSystem.staffLines) {
            if (line.ParentStaff === lastStaff) {
                return line;
            }
        }
        return undefined;
    }

    /**
     * Here the system line is generated, which acts as the container of graphical lines and dots that will be finally rendered.
     * It holds al the logical parameters of the system line.
     * @param xPosition The x position within the system
     * @param lineWidth The total x width
     * @param lineType The line type enum
     * @param linePosition indicates if the line belongs to start or end of measure
     * @param musicSystem
     * @param topMeasure
     * @param bottomMeasure
     */
    protected createSystemLine(xPosition: number, lineWidth: number, lineType: SystemLinesEnum, linePosition: SystemLinePosition,
                               musicSystem: MusicSystem, topMeasure: GraphicalMeasure, bottomMeasure: GraphicalMeasure = undefined): SystemLine {
        throw new Error("not implemented");
    }

    /**
     * Create all the graphical lines and dots needed to render a system line (e.g. bold-thin-dots..).
     * @param systemLine
     */
    protected createLinesForSystemLine(systemLine: SystemLine): void {
        //Empty
    }

    /**
     * Calculates the summed x-width of a possibly given Instrument Brace and/or Group Bracket(s).
     * @returns {number} the x-width
     */
    protected calcBracketsWidth(): number {
        let width: number = 0;
        for (let idx: number = 0, len: number = this.GroupBrackets.length; idx < len; ++idx) {
            const groupBracket: GraphicalObject = this.GroupBrackets[idx];
            width = Math.max(width, groupBracket.PositionAndShape.Size.width);
        }
        for (let idx2: number = 0, len2: number = this.InstrumentBrackets.length; idx2 < len2; ++idx2) {
            const instrumentBracket: GraphicalObject = this.InstrumentBrackets[idx2];
            width = Math.max(width, instrumentBracket.PositionAndShape.Size.width);
        }
        return width;
    }

    protected createInstrumentBracket(firstStaffLine: StaffLine, lastStaffLine: StaffLine): void {
        // no impl here
    }

    /**
     * Creates the bracket of a part group, from the given first staffline to the last one, in the given column left of the
     * staves (see createGroupBrackets()): VexFlow's bracket, a brace, or a thin line with right-angled hooks (square) or
     * without them (line), as the group symbol says.
     */
    protected createGroupBracket(firstStaffLine: StaffLine, lastStaffLine: StaffLine, column: number, groupSymbol: GroupSymbol): void {
        // no impl here
    }

    /** How far left of the staves a group's bracket of the given symbol reaches in the given column, in units. */
    protected groupBracketReach(groupSymbol: GroupSymbol, column: number): number {
        return 0;
    }

    /** How far left of the staves a part's brace reaches in the given column, in units. */
    protected partBraceReach(column: number): number {
        return 0;
    }

    /**
     * How much further left than a part brace beside the staves the system's group brackets and the part braces inside the
     * groups reach, in units: a bracket nested in another group's bracket stands a column further left, as does the brace of
     * a multi-staff part inside a bracketed group (see createGroupBrackets()). The labels move left by as much, so they keep
     * the distance from the brackets that they keep from a part brace.
     */
    private groupBracketsReachBeyondPartBrace(): number {
        let reach: number = 0;
        const reachOfGroups: (groups: InstrumentalGroup[], column: number) => void = (groups: InstrumentalGroup[], column: number): void => {
            for (const group of groups) {
                if (group.InstrumentalGroups.length < 1) {
                    continue;
                }
                const drawn: boolean = group.GroupSymbol !== GroupSymbol.None && this.groupBracketStaffLines(group) !== undefined;
                if (drawn) {
                    reach = Math.max(reach, this.groupBracketReach(group.GroupSymbol, column));
                    const lines: StaffLine[] = this.staffLinesForGroup(group);
                    const hasBracedPart: boolean = lines.some((line: StaffLine, index: number): boolean =>
                        index > 0 && lines[index - 1].ParentStaff.ParentInstrument === line.ParentStaff.ParentInstrument);
                    if (hasBracedPart) { // a part with two or more staves in the system: its brace stands a column further left
                        reach = Math.max(reach, this.partBraceReach(column + 1));
                    }
                }
                reachOfGroups(group.InstrumentalGroups, drawn ? column + 1 : column);
            }
        };
        reachOfGroups(this.staffLines[0]?.ParentStaff.ParentInstrument.GetMusicSheet.InstrumentalGroups ?? [], 0);
        return Math.max(0, reach - this.partBraceReach(0));
    }

    private findFirstVisibleInstrumentInInstrumentalGroup(instrumentalGroup: InstrumentalGroup): Instrument {
        for (let idx: number = 0, len: number = instrumentalGroup.InstrumentalGroups.length; idx < len; ++idx) {
            const groupOrInstrument: InstrumentalGroup = instrumentalGroup.InstrumentalGroups[idx];
            if (groupOrInstrument instanceof Instrument) {
                if ((<Instrument>groupOrInstrument).isVisible()) {
                    return <Instrument>groupOrInstrument;
                }
                continue;
            }
            return this.findFirstVisibleInstrumentInInstrumentalGroup(groupOrInstrument);
        }
        return undefined;
    }

    private findLastVisibleInstrumentInInstrumentalGroup(instrumentalGroup: InstrumentalGroup): Instrument {
        let groupOrInstrument: InstrumentalGroup;
        for (let i: number = instrumentalGroup.InstrumentalGroups.length - 1; i >= 0; i--) {
            groupOrInstrument = instrumentalGroup.InstrumentalGroups[i];
            if (groupOrInstrument instanceof Instrument) {
                if ((<Instrument>groupOrInstrument).isVisible()) {
                    return <Instrument>groupOrInstrument;
                }
                continue;
            }
            return this.findLastVisibleInstrumentInInstrumentalGroup(groupOrInstrument);
        }
        return undefined;
    }

    /**
     * Update the xPosition of the [[MusicSystem]]'s [[StaffLine]]'s due to [[Label]] positioning.
     * @param systemLabelsRightMargin
     */
    private updateMusicSystemStaffLineXPosition(systemLabelsRightMargin: number): void {
        for (let idx: number = 0, len: number = this.StaffLines.length; idx < len; ++idx) {
            const staffLine: StaffLine = this.StaffLines[idx];
            const relative: PointF2D = staffLine.PositionAndShape.RelativePosition;
            relative.x = this.maxLabelLength + systemLabelsRightMargin;
            staffLine.PositionAndShape.RelativePosition = relative;
            staffLine.PositionAndShape.BorderRight = this.boundingBox.Size.width - this.maxLabelLength - systemLabelsRightMargin;
            for (let i: number = 0; i < staffLine.StaffLines.length; i++) {
                const lineEnd: PointF2D = new PointF2D(staffLine.PositionAndShape.Size.width, staffLine.StaffLines[i].End.y);
                staffLine.StaffLines[i].End = lineEnd;
            }
        }
    }
}
