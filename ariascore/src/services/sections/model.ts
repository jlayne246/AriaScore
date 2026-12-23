export type ScoreSection = {
  id: string;
  parentId: string | null;
  title: string;
  startPage: number;
  endPage: number;
  composer?: string;
  keySignature?: string;
  timeSignature?: string;
};

export function validateSections(sections: ScoreSection[], pageCount?: number): void {
  const byId = new Map<string, ScoreSection>();
  for (const section of sections) {
    if (!section || typeof section.id !== 'string' || !section.id || byId.has(section.id)) throw new Error('Invalid or duplicate section ID.');
    if (typeof section.title !== 'string' || !section.title.trim()) throw new Error('Enter a section title.');
    if (!Number.isSafeInteger(section.startPage) || !Number.isSafeInteger(section.endPage) || section.startPage < 1 || section.endPage < section.startPage || (pageCount != null && pageCount > 0 && section.endPage > pageCount)) throw new Error('Enter a valid page range within the score.');
    for (const key of ['composer','keySignature','timeSignature'] as const) {
      if (section[key] != null && typeof section[key] !== 'string') throw new Error('Invalid section metadata.');
    }
    byId.set(section.id, section);
  }
  for (const section of sections) {
    const seen = new Set([section.id]);
    let child = section;
    while (child.parentId !== null) {
      const parent = byId.get(child.parentId);
      if (!parent || seen.has(parent.id)) throw new Error('Choose a valid parent section (no circular nesting).');
      if (child.startPage < parent.startPage || child.endPage > parent.endPage) throw new Error('A subsection must fit inside its parent’s page range.');
      seen.add(parent.id);
      child = parent;
    }
  }
}

export function orderedSections(sections: ScoreSection[]): { section: ScoreSection; depth: number; path: string }[] {
  validateSections(sections);
  const rows: { section: ScoreSection; depth: number; path: string }[] = [];
  const visit = (parentId: string | null, depth: number, prefix: string) => {
    const siblings = sections.filter(s => s.parentId === parentId).sort((a,b) => a.startPage-b.startPage || a.endPage-b.endPage);
    for (const section of siblings) {
      const path = prefix ? prefix + ' / ' + section.title : section.title;
      rows.push({ section, depth, path });
      visit(section.id, depth+1, path);
    }
  };
  visit(null,0,'');
  return rows;
}

export function removeSection(sections: ScoreSection[], id: string): ScoreSection[] {
  const section = sections.find(s => s.id === id);
  if (!section) return sections;
  return sections.filter(s => s.id !== id).map(s => s.parentId === id ? {...s, parentId: section.parentId} : s);
}

export function decodeSections(raw: string | null): ScoreSection[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('Invalid saved contents.');
  validateSections(data);
  return data;
}

export function sectionPages(s: ScoreSection): string {
  return s.startPage === s.endPage ? 'p. '+s.startPage : 'pp. '+s.startPage+'–'+s.endPage;
}

export type SectionMetadata = Pick<ScoreSection,'composer'|'keySignature'|'timeSignature'>;

/** Blank overrides inherit from the nearest ancestor, then the collection. */
export function inheritedSectionMetadata(sections: ScoreSection[], parentId: string | null, collection: SectionMetadata = {}): SectionMetadata {
  const byId = new Map(sections.map(s => [s.id,s]));
  const result: SectionMetadata = {};
  const seen = new Set<string>();
  let parent = parentId === null ? undefined : byId.get(parentId);
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id);
    for (const key of ['composer','keySignature','timeSignature'] as const) {
      if (!result[key]?.trim() && parent[key]?.trim()) result[key] = parent[key];
    }
    parent = parent.parentId === null ? undefined : byId.get(parent.parentId);
  }
  for (const key of ['composer','keySignature','timeSignature'] as const) {
    if (!result[key]?.trim() && collection[key]?.trim()) result[key] = collection[key];
  }
  return result;
}

export function effectiveSectionMetadata(section: ScoreSection, sections: ScoreSection[], collection: SectionMetadata = {}): SectionMetadata {
  const inherited = inheritedSectionMetadata(sections,section.parentId,collection);
  return {
    composer:section.composer?.trim()||inherited.composer,
    keySignature:section.keySignature?.trim()||inherited.keySignature,
    timeSignature:section.timeSignature?.trim()||inherited.timeSignature,
  };
}

export type SectionRange = Pick<ScoreSection,'startPage'|'endPage'>;
export type SectionTreeRow = ReturnType<typeof orderedSections>[number];

export function rangeContains(parent:SectionRange,child:SectionRange,strict=false):boolean {
  return parent.startPage<=child.startPage&&parent.endPage>=child.endPage&&
    (!strict||parent.startPage<child.startPage||parent.endPage>child.endPage);
}

/** Excludes the edited node and its descendants; an explicit parent can share its exact range. */
export function eligibleSectionParents(sections:ScoreSection[],sectionId:string,range?:SectionRange):ScoreSection[] {
  const byId=new Map(sections.map(s=>[s.id,s]));
  return sections.filter(s=>{
    if(range&&!rangeContains(s,range))return false;
    let ancestor:ScoreSection|undefined=s;
    const seen=new Set<string>();
    while(ancestor){
      if(ancestor.id===sectionId||seen.has(ancestor.id))return false;
      seen.add(ancestor.id);
      ancestor=ancestor.parentId===null?undefined:byId.get(ancestor.parentId);
    }
    return true;
  });
}

/** A unique smallest strictly containing interval is a suggestion, never an automatic move. */
export function suggestSectionParent(sections:ScoreSection[],sectionId:string,range:SectionRange):ScoreSection|null {
  const candidates=eligibleSectionParents(sections,sectionId,range).filter(s=>rangeContains(s,range,true));
  candidates.sort((a,b)=>(a.endPage-a.startPage)-(b.endPage-b.startPage));
  if(!candidates.length)return null;
  if(candidates.length>1&&candidates[0].endPage-candidates[0].startPage===candidates[1].endPage-candidates[1].startPage)return null;
  return candidates[0];
}

/** Only siblings strictly enclosed by the new parent may be offered for grouping. */
export function groupingCandidates(sections:ScoreSection[],parentId:string):ScoreSection[] {
  const parent=sections.find(s=>s.id===parentId);
  if(!parent)return [];
  return sections.filter(s=>s.id!==parent.id&&s.parentId===parent.parentId&&rangeContains(parent,s,true));
}

export function groupSectionChildren(sections:ScoreSection[],parentId:string,childIds:ReadonlySet<string>):ScoreSection[] {
  const allowed=new Set(groupingCandidates(sections,parentId).map(s=>s.id));
  const next=sections.map(s=>allowed.has(s.id)&&childIds.has(s.id)?{...s,parentId}:s);
  validateSections(next);
  return next;
}

export function sectionBranchIds(sections:ScoreSection[]):Set<string> {
  return new Set(sections.flatMap(s=>s.parentId===null?[]:[s.parentId]));
}

export function visibleSectionRows(rows:SectionTreeRow[],collapsed:ReadonlySet<string>):SectionTreeRow[] {
  const result:SectionTreeRow[]=[];
  let hiddenDepth:number|null=null;
  for(const row of rows){
    if(hiddenDepth!==null&&row.depth>hiddenDepth)continue;
    hiddenDepth=null;
    result.push(row);
    if(collapsed.has(row.section.id))hiddenDepth=row.depth;
  }
  return result;
}
