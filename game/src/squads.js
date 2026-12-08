/* squads.js — invented clubs, colours and named 7+3 squads for the cup run.
   Every team here is fictional; no real clubs, players or brands are referenced. */
(function (global) {
  'use strict';
  const FL = global.FL98 || (global.FL98 = {});

  const TEAM_META = {
    garuda: {
      id: 'garuda', name: 'GARUDA CITY', short: 'GAR', initials: 'GC',
      kit: 0x21c5ae, shorts: 0x0c5c58, socks: 0xe6fff7, trim: 0xffe06a, keeper: 0xffd35c,
      skin: [0xd19a6c, 0xb87a52, 0xe0b184, 0x9c603f],
      color: '#2ad3bb'
    },
    kala: {
      id: 'kala', name: 'KALA UNITED', short: 'KAL', initials: 'KU',
      kit: 0x3f7fd0, shorts: 0x183a63, socks: 0xdfe9f5, trim: 0xffd35c, keeper: 0xff8a3d,
      skin: [0xc98a5e, 0xa96c48, 0xdba77d, 0x8f573a],
      color: '#74a9f0'
    },
    banteng: {
      id: 'banteng', name: 'BANTENG ROVERS', short: 'BAN', initials: 'BR',
      kit: 0xe0384a, shorts: 0x59131c, socks: 0xffe8d2, trim: 0x2ad3bb, keeper: 0x6fd7ff,
      skin: [0xc98a5e, 0xa96c48, 0xdba77d, 0x8f573a],
      color: '#ff6a78'
    },
    singa: {
      id: 'singa', name: 'SINGA ROYALS', short: 'SIN', initials: 'SR',
      kit: 0xf0a51e, shorts: 0x5b3408, socks: 0xfff0cf, trim: 0x2ad3bb, keeper: 0x9de0ff,
      skin: [0xd19a6c, 0xb87a52, 0xe0b184, 0x9c603f],
      color: '#ffc457'
    }
  };

  // Seven starters (1 GK, 2 DF, 3 MF, 1 FW in the base shape) and three bench players.
  const SQUADS = {
    garuda: [
      { name: 'Prama Setiawan', number: 1, role: 'GK', rating: 6.8 },
      { name: 'Rangga Wijaya', number: 2, role: 'DF', rating: 7.0 },
      { name: 'Bima Saputra', number: 3, role: 'DF', rating: 6.9 },
      { name: 'Arif Nugroho', number: 4, role: 'MF', rating: 7.2 },
      { name: 'Surya Prakoso', number: 5, role: 'MF', rating: 7.1 },
      { name: 'Fajar Ramadhan', number: 6, role: 'MF', rating: 7.0 },
      { name: 'Bagas Pratama', number: 7, role: 'FW', rating: 7.8 },
      { name: 'Rendi Maulana', number: 8, role: 'MF', rating: 6.7 },
      { name: 'Tama Kusuma', number: 9, role: 'FW', rating: 6.9 },
      { name: 'Yoga Febriansyah', number: 10, role: 'DF', rating: 6.6 }
    ],
    kala: [
      { name: 'Seldon Maru', number: 1, role: 'GK', rating: 6.8 },
      { name: 'Ivan Darsono', number: 2, role: 'DF', rating: 6.9 },
      { name: 'Niko Salim', number: 3, role: 'DF', rating: 7.0 },
      { name: 'Reza Aditama', number: 4, role: 'MF', rating: 7.1 },
      { name: 'Yandi Kurnia', number: 5, role: 'MF', rating: 7.0 },
      { name: 'Oscar Wibawa', number: 6, role: 'MF', rating: 7.4 },
      { name: 'Mario Suteja', number: 7, role: 'FW', rating: 7.6 },
      { name: 'Bimo Laras', number: 8, role: 'MF', rating: 6.8 },
      { name: 'Rian Puspita', number: 9, role: 'FW', rating: 7.0 },
      { name: 'Gilang Nugraha', number: 10, role: 'DF', rating: 6.7 }
    ],
    banteng: [
      { name: 'Mateo Bintara', number: 1, role: 'GK', rating: 7.0 },
      { name: 'Darma Suteki', number: 2, role: 'DF', rating: 7.1 },
      { name: 'Rangga Tama', number: 3, role: 'DF', rating: 7.0 },
      { name: 'Eka Wijaya', number: 4, role: 'MF', rating: 7.2 },
      { name: 'Firman Saleh', number: 5, role: 'MF', rating: 7.1 },
      { name: 'Guntur Adi', number: 6, role: 'MF', rating: 7.3 },
      { name: 'Hendra Kusuma', number: 7, role: 'FW', rating: 7.8 },
      { name: 'Slamet Riyadi', number: 8, role: 'MF', rating: 7.0 },
      { name: 'Rangga Mahendra', number: 9, role: 'FW', rating: 7.2 },
      { name: 'Aprianto Jaya', number: 10, role: 'DF', rating: 6.9 }
    ],
    singa: [
      { name: 'Raja Mahendra', number: 1, role: 'GK', rating: 7.2 },
      { name: 'Aldo Pranata', number: 2, role: 'DF', rating: 7.3 },
      { name: 'Bima Sakti', number: 3, role: 'DF', rating: 7.4 },
      { name: 'Cahya Wijaya', number: 4, role: 'MF', rating: 7.5 },
      { name: 'Danang Setiawan', number: 5, role: 'MF', rating: 7.4 },
      { name: 'Eka Saputra', number: 6, role: 'MF', rating: 7.6 },
      { name: 'Farhan Aditya', number: 7, role: 'FW', rating: 8.1 },
      { name: 'Gilang Mahendra', number: 8, role: 'MF', rating: 7.3 },
      { name: 'Hafiz Prakoso', number: 9, role: 'FW', rating: 7.5 },
      { name: 'Intan Permana', number: 10, role: 'DF', rating: 7.1 }
    ]
  };

  function teamMeta(id) {
    return TEAM_META[id] || TEAM_META.garuda;
  }

  function clone(entry) {
    return { name: entry.name, number: entry.number, role: entry.role, rating: entry.rating };
  }

  // A fresh copy so substitutions never mutate the source data.
  function squad(id) {
    const source = SQUADS[id] || SQUADS.garuda;
    return {
      id: id,
      starters: source.slice(0, 7).map(clone),
      bench: source.slice(7).map(clone)
    };
  }

  function shortName(name) {
    return String(name).split(' ')[0];
  }

  function findStarter(entries, role, exclude) {
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry === exclude) continue;
      if (role === 'FW' && entry.role === 'FW') return entry;
    }
    for (let i = 0; i < entries.length; i++) {
      if (entries[i] !== exclude && entries[i].role !== 'GK') return entries[i];
    }
    return entries[0];
  }

  FL.Squads = {
    TEAM_META: TEAM_META,
    SQUADS: SQUADS,
    teamMeta: teamMeta,
    squad: squad,
    clone: clone,
    shortName: shortName,
    findStarter: findStarter
  };
})(window);
