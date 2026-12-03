import { describe, expect, it } from 'vitest';
import { buildMindMap } from './mindmap';
import type { DocumentSummary } from '../providers/provider';

const SUMMARY: DocumentSummary = {
  executiveSummary: 'Executive summary text.',
  keyPoints: ['Revenue grew 10% year over year. Costs fell.'],
  sections: [
    { title: 'Background', pageStart: 1, pageEnd: 2, summary: 'The company was founded in 1990. It grew slowly.' },
    { title: '', pageStart: 3, pageEnd: 3, summary: 'Findings text.' },
  ],
};

describe('buildMindMap', () => {
  it('roots the tree at the document name', () => {
    const root = buildMindMap(SUMMARY, 'report.pdf');
    expect(root.kind).toBe('root');
    expect(root.label).toBe('report');
  });

  it('creates a Key points branch with leaf children', () => {
    const root = buildMindMap(SUMMARY, 'report.pdf');
    const keyPoints = root.children.find((child) => child.label === 'Key points');
    expect(keyPoints?.kind).toBe('branch');
    expect(keyPoints?.children[0]?.label).toBe('Revenue grew 10% year over year.');
  });

  it('creates one branch per section with page ranges and a leaf idea', () => {
    const root = buildMindMap(SUMMARY, 'report.pdf');
    const section = root.children.find((child) => child.label === 'Background');
    expect(section?.kind).toBe('branch');
    expect(section?.pageStart).toBe(1);
    expect(section?.pageEnd).toBe(2);
    expect(section?.children[0]?.label).toBe('The company was founded in 1990.');
    expect(section?.children[0]?.kind).toBe('leaf');
  });

  it('falls back to "Section" for untitled sections', () => {
    const root = buildMindMap(SUMMARY, 'report.pdf');
    expect(root.children.filter((child) => child.label === 'Section')).toHaveLength(1);
  });

  it('omits the Key points branch when there are none', () => {
    const root = buildMindMap(
      { ...SUMMARY, keyPoints: [] },
      'report.pdf',
    );
    expect(root.children.find((child) => child.label === 'Key points')).toBeUndefined();
  });

  it('handles an empty summary without throwing', () => {
    const root = buildMindMap(
      { executiveSummary: '', keyPoints: [], sections: [] },
      '',
    );
    expect(root.label).toBe('Document');
    expect(root.children).toEqual([]);
  });
});
