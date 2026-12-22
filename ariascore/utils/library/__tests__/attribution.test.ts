import {
  getScoreAttribution,
  getScoreContributors,
} from "../attribution";

describe("shared score attribution", () => {
  it("credits an arranger when no composer is known", () => {
    expect(getScoreAttribution({
      metadata: { document_type: "Single Work", arranger: " David Willcocks " },
    })).toMatchObject({
      role: "arranger",
      displayName: "Arr. David Willcocks",
      isUnknown: false,
    });
  });

  it("includes composer and arranger in the display attribution", () => {
    const score = {
      metadata: {
        document_type: "Single Work",
        composer: "George Frideric Handel",
        arranger: "Frank Kuykendall",
      },
    };
    expect(getScoreAttribution(score).displayName)
      .toBe("George Frideric Handel (Arr. Frank Kuykendall)");
    expect(getScoreContributors(score))
      .toEqual(["George Frideric Handel", "Frank Kuykendall"]);
  });

  it("prioritizes the editor for a collection", () => {
    expect(getScoreAttribution({
      metadata: { document_type: "Collection", composer: "Composer", editor: "Editor" },
    }).displayName).toBe("Ed. Editor");
  });

  it("recognizes missing or blank credits as unknown", () => {
    expect(getScoreAttribution({ metadata: { composer: " " } }).isUnknown).toBe(true);
  });
});
