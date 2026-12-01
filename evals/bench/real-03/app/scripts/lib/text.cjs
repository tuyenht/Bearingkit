'use strict';

// The part of a Markdown file under its frontmatter; the whole of it where there is none.
function stripFrontmatter(text) {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

module.exports = { stripFrontmatter };
