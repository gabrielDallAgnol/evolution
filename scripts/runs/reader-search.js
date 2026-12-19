// The fourth part of reader.js: opens it again on Search, asking for a table.
const r = g.features.reader;
r.open('search');
r.find('I want to build a table');
go(0.2);
return `open ${r.isOpen} on ${r.tab}`;
