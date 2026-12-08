(() => {
  'use strict';
  const normalize = value => String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const SYNONYMS = [
    ['transcriberen', 'transcriptie', 'transcripties', 'transcribing'],
    ['dpia', 'gegevensbeschermingseffectbeoordeling', 'data protection impact assessment'],
    ['unplugged', 'zonder computer', 'zonder computers', 'zonder leerlinglaptop', 'zonder leerlinglaptops'],
    ['ecosysteem', 'ecosystemen'], ['beslisboom', 'beslisbomen'],
    ['deepfake', 'deepfakes', 'nepbeeld', 'nepbeelden'],
    ['werkblad', 'werkbladen', 'leerlingblad', 'knipblad'],
    ['ai literacy', 'ai geletterdheid'], ['toetsen', 'toetsing', 'examinering'],
    ['lesontwerp', 'lesvoorbereiding', 'lesplanning', 'lesplan', 'lesplannen'],
    ['privacy', 'avg', 'persoonsgegevens'], ['ai wet', 'ai act', 'ai verordening'],
    ['veilige ai', 'ai werkplek', 'veilige omgeving'], ['subsidie', 'subsidies', 'financiering', 'call', 'calls', 'regeling'],
    ['beleid', 'beleidskader', 'richtlijn', 'voorbeeldbeleid'], ['training', 'trainingen', 'scholing', 'professionalisering', 'workshop', 'workshops', 'cursus', 'trainer', 'trainers'],
    ['tool', 'hulpmiddel', 'product', 'voorziening'], ['prompting', 'prompten', 'prompt'], ['boek', 'boeken', 'leesboek', 'studieboek', 'handboek']
  ];
  const QUERY_STOPWORDS = new Set(['ik', 'ben', 'wij', 'zijn', 'zoek', 'zoeken', 'iets', 'over', 'voor', 'de', 'het', 'een', 'en', 'of', 'naar', 'graag', 'wil', 'willen', 'nodig', 'informatie', 'in']);

  const synonyms = SYNONYMS.flatMap(group => group.map(term => ({tokens: normalize(term).split(' '), group})))
    .sort((a, b) => b.tokens.length - a.tokens.length);
  function queryGroups(normalized) {
    const tokens = normalized.split(' ').filter(Boolean), groups = [];
    for (let i = 0; i < tokens.length;) {
      const synonym = synonyms.find(item => item.tokens.every((token, offset) => tokens[i + offset] === token));
      if (synonym) { groups.push(synonym.group.map(term => normalize(term).split(' '))); i += synonym.tokens.length; }
      else { if (!QUERY_STOPWORDS.has(tokens[i])) groups.push([[tokens[i]]]); i++; }
    }
    if (!groups.length && normalized) groups.push([tokens]);
    if (tokens.includes('ai') && tokens.includes('vermelden')) {
      const group = groups.find(alternatives => alternatives.some(words => words.join(' ') === 'vermelden'));
      if (group) group.push(['transparantie']);
    }
    return groups;
  }

  function levenshtein(left, right) {
    const a = normalize(left), b = normalize(right);
    const row = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      let previous = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j += 1) {
        const current = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
        previous = current;
      }
    }
    return row[b.length];
  }
  function phrasePresent(text, phrase) {
    return (` ${text} `).includes(` ${normalize(phrase)} `);
  }
  function wordMatches(words, token, fuzzy) {
    return words.some(word => {
      if (word === token || (token.length >= 3 && word.startsWith(token))) return true;
      if (!fuzzy || token.length < 4 || word.length < 4 || token[0] !== word[0] || /[0-9]/.test(token + word)) return false;
      const limit = Math.min(token.length, word.length) >= 10 ? 2 : 1;
      return Math.abs(token.length - word.length) <= limit && levenshtein(token, word) <= limit;
    });
  }
  function groupsMatch(groups, text, matchesToken) {
    return groups.every(group =>
      group.some(alternative => alternative[0] === 'zonder' && alternative.length > 1
        ? phrasePresent(text, alternative.join(' '))
        : alternative.every(token => matchesToken(token))));
  }
  window.AtlasSearch = {normalize, SYNONYMS, QUERY_STOPWORDS, queryGroups, levenshtein, phrasePresent, wordMatches, groupsMatch};
})();
