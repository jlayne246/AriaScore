import { setlistEntryFilename, setlistExportFilename } from "../scoreExportFilename";
describe("setlist filenames",()=>{
  it("numbers repeated entries and sanitises unsafe names",()=>{
    expect(setlistEntryFilename("Hymn / tune",0,12)).toBe("01 - Hymn _ tune.pdf");
    expect(setlistEntryFilename("Hymn / tune",1,12)).toBe("02 - Hymn _ tune.pdf");
    expect(setlistEntryFilename("Hymn",0,120)).toBe("001 - Hymn.pdf");
  });
  it("preserves the archive extension and annotated suffix",()=>{
    expect(setlistExportFilename("Carols",true,"zip")).toBe("Carols - Annotated.zip");
    expect(setlistExportFilename("Carols",false,"pdf")).toBe("Carols.pdf");
    expect(setlistExportFilename("x".repeat(100),true,"zip")).toMatch(/ - Annotated\.zip$/);
  });
});
