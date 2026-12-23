import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Crest } from '@/components/Crest';
import { crestsByName, crestSrc, teamAbbreviation } from '@/utils/crest';

const CMS = 'https://dpf0m541u9zk8.cloudfront.net/ru/team/91273.png?v=1';
const RESIZED =
  '/.netlify/images?url=https%3A%2F%2Fdpf0m541u9zk8.cloudfront.net%2Fru%2Fteam%2F91273.png%3Fv%3D1&w=96&h=96&fit=contain';
const PLACEHOLDER = 'https://d26phqdbpt0w91.cloudfront.net/NonVideo/d89f330c.png';

afterEach(() => vi.unstubAllEnvs());

describe('crestSrc', () => {
  it("is resized by the image CDN on Netlify, and the CMS's own elsewhere", () => {
    expect(crestSrc(CMS)).toBe(CMS);
    vi.stubEnv('IMAGE_CDN', '1');
    expect(crestSrc(CMS)).toBe(RESIZED);
    expect(crestSrc('')).toBe('');
    expect(crestSrc(undefined)).toBe('');
  });
});

describe('crestsByName', () => {
  it('leaves out a team with no real crest, so it shows its initials', () => {
    expect(
      crestsByName([{ name: 'Rocky Gorge MD1', crest: CMS }, { name: 'New MD1', crest: PLACEHOLDER }, { name: 'None MD1' }])
    ).toEqual({ 'Rocky Gorge MD1': CMS });
  });
});

describe('teamAbbreviation', () => {
  it('builds short codes from team names', () => {
    expect(teamAbbreviation('Rocky Gorge MD3')).toBe('RGM');
    expect(teamAbbreviation('NOVA MD3')).toBe('NM');
  });
});

describe('Crest', () => {
  it("keeps the CMS's image as the fallback for the resized one", () => {
    vi.stubEnv('IMAGE_CDN', '1');
    const html = renderToStaticMarkup(<Crest src={CMS} alt="Rocky Gorge" name="Rocky Gorge MD3" />);
    expect(html).toContain('src="/.netlify/images?');
    expect(html).toContain(`data-remote="${CMS}"`);
  });

  it('renders nothing without a source', () => {
    expect(renderToStaticMarkup(<Crest src="" alt="Nobody" />)).toBe('');
  });

  it('renders an initials avatar for the generic placeholder badge', () => {
    const html = renderToStaticMarkup(
      <Crest
        src="https://d26phqdbpt0w91.cloudfront.net/NonVideo/d89f330c-59ec-44cb-b7c1-f23052bfa9ee.png"
        alt="Unlisted Club"
        name="Unlisted Club WD3"
      />
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('>UCW</div>');
  });
});
