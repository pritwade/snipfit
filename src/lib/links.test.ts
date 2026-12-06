import { describe, expect, it } from 'vitest';
import { linkMarkup, normalizeUrl, parseLinks, stripLinks } from './links';

describe('parseLinks', () => {
  it('reads [text](url) links', () => {
    expect(parseLinks('Toronto | [LinkedIn](https://linkedin.com/in/jane) | jane@x.com')).toEqual([
      { text: 'Toronto | ' },
      { text: 'LinkedIn', url: 'https://linkedin.com/in/jane' },
      { text: ' | ' },
      { text: 'jane@x.com', url: 'mailto:jane@x.com' },
    ]);
  });

  it('finds bare web addresses', () => {
    const s = parseLinks('Portfolio: github.com/jane/proj and https://jane.dev.');
    expect(s.filter(x => x.url).map(x => [x.text, x.url])).toEqual([
      ['github.com/jane/proj', 'https://github.com/jane/proj'],
      ['https://jane.dev', 'https://jane.dev'],
    ]);
    expect(s.at(-1)).toEqual({ text: '.' });
  });

  it('leaves normal text alone', () => {
    expect(parseLinks('Built SQL reports, cut time by 30%.')).toEqual([{ text: 'Built SQL reports, cut time by 30%.' }]);
  });
});

describe('helpers', () => {
  it('strips link markup for reading', () => {
    expect(stripLinks('See [my GitHub](https://github.com/j) now')).toBe('See my GitHub now');
  });
  it('normalizes addresses', () => {
    expect(normalizeUrl('linkedin.com/in/j')).toBe('https://linkedin.com/in/j');
    expect(normalizeUrl('a@b.co')).toBe('mailto:a@b.co');
  });
  it('only adds brackets when the text differs from the address', () => {
    expect(linkMarkup('LinkedIn', 'https://linkedin.com/in/j')).toBe('[LinkedIn](https://linkedin.com/in/j)');
    expect(linkMarkup('linkedin.com/in/j', 'https://www.linkedin.com/in/j/')).toBe('linkedin.com/in/j');
    expect(linkMarkup('jane@x.com', 'mailto:jane@x.com')).toBe('jane@x.com');
  });
});

import { listLinks, replaceLink } from './links';

describe('listLinks', () => {
  const resume = 'Jane\nToronto | [LinkedIn](https://github.com/jane) | jane@x.com\n• Portfolio at http://jane.dev and [GitHub](https://github.com/)';
  const links = listLinks(resume);

  it('finds every link in order, with its line', () => {
    expect(links.map(l => [l.text, l.line])).toEqual([['LinkedIn', 2], ['jane@x.com', 2], ['http://jane.dev', 3], ['GitHub', 3]]);
  });

  it('flags links that look wrong', () => {
    expect(links[0].warnings).toContain('Says "LinkedIn" but goes to github.com.');
    expect(links[1].warnings).toEqual([]);
    expect(links[2].warnings[0]).toMatch(/http:\/\//);
    expect(links[3].warnings).toContain('Goes to the GitHub home page, not your profile.');
  });

  it('flags a broken address', () => {
    expect(listLinks('[Site](https://mysite)')[0].warnings[0]).toMatch(/no ending/);
  });

  it('replaces or removes one link', () => {
    expect(replaceLink(resume, links[0], 'LinkedIn', 'linkedin.com/in/jane')).toContain('[LinkedIn](https://linkedin.com/in/jane) | jane@x.com');
    expect(replaceLink(resume, links[0], 'LinkedIn', '')).toContain('Toronto | LinkedIn | jane@x.com');
  });
});
