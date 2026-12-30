import { SourceMeasure } from "../SourceMeasure";
import { Dashes } from "./ContinuousExpressions/Dashes";

export class AbstractExpression {
    protected placement: PlacementEnum;
    public parentMeasure: SourceMeasure; // could be undefined
    public ColorXML: string;
    /** The xml:lang of the expression's words, see Label.language. */
    public language: string;
    /** The vertical position the file gives the words or dynamic, in tenths of a staff space, up from the top line of the
     *  staff: MusicXML default-y plus relative-y. Undefined without a default-y (see ExpressionReader.readYPositionXml()). */
    public YPositionXml: number;
    /** Whether the file says the words start at their position: MusicXML halign, or justify without halign, is "left". */
    public LeftAligned: boolean;
    /** Whether the file says "above" but positions the words or dynamic below the staff, so that the reader sets their placement to below. */
    public MovedBelow: boolean;
    /** The dashed line that extends the expression's text up to where it stops applying, e.g. "cresc. - - - -":
     *  MusicXML `<dashes>`. Undefined if the text has none. */
    public Dashes: Dashes;

    constructor(placement: PlacementEnum) {
        this.placement = placement;
    }

    protected static isStringInStringList(stringList: Array<string>, inputString: string): boolean {
        for (let idx: number = 0, len: number = stringList.length; idx < len; ++idx) {
            const s: string = stringList[idx];
            if (inputString.toLowerCase() === s.toLowerCase().trim()) {
                return true;
            }
        }
        return false;
    }

    /** Placement of the expression */
    public get Placement(): PlacementEnum { return this.placement; }

    public static PlacementEnumFromString(placementString: string): PlacementEnum {
        switch (placementString.toLowerCase()) {
            case "above":
                return PlacementEnum.Above;
            case "below":
                return PlacementEnum.Below;
            case "aboveorbelow":
            case "abovebelow":
                return PlacementEnum.AboveOrBelow;
            case "left":
                return PlacementEnum.Left;
            case "right":
                return PlacementEnum.Right;
            case "auto":
            default:
                return PlacementEnum.NotYetDefined;
        }
    }
}

export enum PlacementEnum {
    Above = 0,
    Below = 1,
    Left = 2,
    Right = 3,
    NotYetDefined = 4,
    AboveOrBelow = 5, // for piano scores, above for right hand, below for left hand
}
