// Bu dosya tools/verify-puzzles.js tarafından Stockfish ile üretildi. Elle düzenleme.
// tree: { kabulEdilenHamle(uci): { san, reply?, replySan?, next? } }
window.OMER_PUZZLES = [
 {
  "id": "koridor",
  "title": "Koridor Matı",
  "theme": "mat1",
  "rating": 600,
  "goal": {
   "mate": 1
  },
  "fen": "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
  "lesson": "Şahın önündeki piyonlar kaçış karelerini kapatırsa son yatay (koridor) en zayıf noktadır. Kendi oyunlarında h3/h6 gibi bir \"nefes deliği\" açmayı unutma.",
  "tree": {
   "d1d8": {
    "san": "Rd8#"
   }
  }
 },
 {
  "id": "aptal",
  "title": "Aptal Matı",
  "theme": "mat1",
  "rating": 500,
  "goal": {
   "mate": 1
  },
  "lesson": "f ve g piyonlarını erken oynamak e1-h4 köşegenini açar. Açılışta şahının önündeki piyonlara gereksiz dokunma.",
  "fen": "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
  "tree": {
   "d8h4": {
    "san": "Qh4#"
   }
  }
 },
 {
  "id": "coban",
  "title": "Çoban Matı",
  "theme": "mat1",
  "rating": 550,
  "goal": {
   "mate": 1
  },
  "lesson": "f7 (beyaz için f2) yalnızca şah tarafından korunur. Vezir ve fil aynı zayıf kareye baktığında tehdidi hemen gör: ...Vf6 ya da ...g6 savunurdu.",
  "fen": "r1bqkbnr/ppp2ppp/2np4/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4",
  "tree": {
   "h5f7": {
    "san": "Qxf7#"
   }
  }
 },
 {
  "id": "bogulmus",
  "title": "Boğulmuş Mat",
  "theme": "mat1",
  "rating": 800,
  "goal": {
   "mate": 1
  },
  "fen": "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1",
  "lesson": "Şah kendi taşlarıyla sarılıysa tek bir at şahı mat edebilir. Atın şah çektiği kareleri her zaman hesapla.",
  "tree": {
   "g5f7": {
    "san": "Nf7#"
   }
  }
 },
 {
  "id": "arap",
  "title": "Arap Matı",
  "theme": "mat1",
  "rating": 750,
  "goal": {
   "mate": 1
  },
  "fen": "7k/1R6/5N2/8/8/8/8/6K1 w - - 0 1",
  "lesson": "Kale ve at köşedeki şaha karşı mükemmel bir ekiptir: at hem kaleyi korur hem de kaçış karesini tutar.",
  "tree": {
   "b7h7": {
    "san": "Rh7#"
   }
  }
 },
 {
  "id": "anastasia",
  "title": "Anastasia Matı",
  "theme": "mat1",
  "rating": 850,
  "goal": {
   "mate": 1
  },
  "fen": "8/4N1pk/8/8/8/R7/5PPP/6K1 w - - 0 1",
  "lesson": "e7'deki at g6 ve g8'i tutuyor; kale de h hattına gelince şahın gidecek yeri kalmıyor.",
  "tree": {
   "a3h3": {
    "san": "Rh3#"
   }
  }
 },
 {
  "id": "merdiven",
  "title": "Merdiven Matı",
  "theme": "mat1",
  "rating": 500,
  "goal": {
   "mate": 1
  },
  "fen": "6k1/R7/1R6/8/8/8/8/6K1 w - - 0 1",
  "lesson": "İki kale sırayla yatayları keserek şahı kenara iter. Oyun sonunda bu tekniği mutlaka bil.",
  "tree": {
   "b6b8": {
    "san": "Rb8#"
   }
  }
 },
 {
  "id": "apolet",
  "title": "Apolet Matı",
  "theme": "mat1",
  "rating": 700,
  "goal": {
   "mate": 1
  },
  "fen": "3rkr2/8/8/8/8/8/Q7/4K3 w - - 0 1",
  "lesson": "Şahın iki yanındaki kendi kaleleri kaçış karelerini kapatıyor. Önden gelen bir şah çekme yetiyor.",
  "tree": {
   "a2e6": {
    "san": "Qe6#"
   }
  }
 },
 {
  "id": "lolli",
  "title": "Lolli Matı",
  "theme": "mat1",
  "rating": 650,
  "goal": {
   "mate": 1
  },
  "fen": "6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1",
  "lesson": "f6'daki piyon g7'yi kontrol ediyor; vezir oraya korumalı girer. Rok yapılmış şahın önündeki karelere dikkat.",
  "tree": {
   "h6g7": {
    "san": "Qg7#"
   }
  }
 },
 {
  "id": "boden",
  "title": "Boden Matı",
  "theme": "mat1",
  "rating": 900,
  "goal": {
   "mate": 1
  },
  "fen": "2kr4/p2n4/1p6/8/5B2/8/5PPP/5BK1 w - - 0 1",
  "lesson": "Çapraz duran iki fil uzun rok yapmış şahı ağ gibi sarar. Uzun rok sonrası b7 ve c7 karelerini sağlam tut.",
  "tree": {
   "f1a6": {
    "san": "Ba6#"
   }
  }
 },
 {
  "id": "philidor",
  "title": "Philidor Mirası",
  "theme": "mat2",
  "rating": 1200,
  "goal": {
   "mate": 2
  },
  "fen": "r6k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1",
  "lesson": "Önce vezir fedası kaleyi g8'e çeker, sonra at boğulmuş mat yapar. Fedanın amacı rakip taşı kötü kareye zorlamaktır.",
  "tree": {
   "b3g8": {
    "san": "Qg8+",
    "reply": "a8g8",
    "replySan": "Rxg8",
    "next": {
     "h6f7": {
      "san": "Nf7#"
     }
    }
   }
  }
 },
 {
  "id": "kale-cifti",
  "title": "Kale Çifti",
  "theme": "mat2",
  "rating": 1000,
  "goal": {
   "mate": 2
  },
  "fen": "3r2k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1",
  "lesson": "Aynı hatta yığılmış iki kale, tek savunucuyu değiş tokuşla ortadan kaldırır. Koridor savunması tek taşa kalırsa çöker.",
  "tree": {
   "e2e8": {
    "san": "Re8+",
    "reply": "d8e8",
    "replySan": "Rxe8",
    "next": {
     "e1e8": {
      "san": "Rxe8#"
     }
    }
   }
  }
 },
 {
  "id": "legal",
  "title": "Légal Tuzağı",
  "theme": "mat2",
  "rating": 1100,
  "goal": {
   "mate": 2
  },
  "lesson": "Vezir fedası bir tuzaktı: siyah veziri alınca küçük taşlar mat ağı örüyor. Açılışta \"bedava\" taşa uzanmadan önce rakibin neden verdiğini sor.",
  "fen": "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6",
  "tree": {
   "c4f7": {
    "san": "Bxf7+",
    "reply": "e8e7",
    "replySan": "Ke7",
    "next": {
     "c3d5": {
      "san": "Nd5#"
     }
    }
   }
  }
 },
 {
  "id": "opera",
  "title": "Opera Oyunu (Morphy, 1858)",
  "theme": "mat2",
  "rating": 1300,
  "goal": {
   "mate": 2
  },
  "lesson": "Morphy taşlarını hızla geliştirdi, hatları açtı ve geliştirmede geri kalan rakibini cezalandırdı. Gelişim avantajı kalıcı değildir: hemen kullanılmalı.",
  "fen": "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16",
  "tree": {
   "b3b8": {
    "san": "Qb8+",
    "reply": "d7b8",
    "replySan": "Nxb8",
    "next": {
     "d1d8": {
      "san": "Rd8#"
     }
    }
   }
  }
 },
 {
  "id": "anastasia2",
  "title": "Vezir Fedası ve Anastasia",
  "theme": "mat2",
  "rating": 1350,
  "goal": {
   "mate": 2
  },
  "fen": "r6k/4Nppp/8/8/7Q/4R3/6PP/6K1 w - - 0 1",
  "lesson": "h7'deki piyon şahın tek savunucusu. Vezir onu alarak şahı açığa çeker, kale de h hattından bitirir.",
  "tree": {
   "h4h7": {
    "san": "Qxh7+",
    "reply": "h8h7",
    "replySan": "Kxh7",
    "next": {
     "e3h3": {
      "san": "Rh3#"
     }
    }
   }
  }
 },
 {
  "id": "at-catali",
  "title": "Kraliyet Çatalı",
  "theme": "catal",
  "rating": 800,
  "goal": {
   "win": 2
  },
  "fen": "r3k3/5pp1/8/1N6/8/8/PP3PP1/4K3 w - - 0 1",
  "lesson": "At aynı anda iki taşa saldırabilir. Şah çekerek yapılan çatal en güçlüsüdür, çünkü rakip önce şahını kurtarmak zorunda.",
  "tree": {
   "b5c7": {
    "san": "Nc7+",
    "reply": "e8d7",
    "replySan": "Kd7",
    "next": {
     "c7a8": {
      "san": "Nxa8"
     }
    }
   }
  }
 },
 {
  "id": "fil-catali",
  "title": "Uzun Köşegen Çatalı",
  "theme": "catal",
  "rating": 900,
  "goal": {
   "win": 2
  },
  "fen": "7k/p6p/8/8/8/8/P4PK1/r1B5 w - - 0 1",
  "lesson": "Uzun köşegen a1'den h8'e uzanır. Aynı çizgide duran şah ve korumasız kale bir fil şahıyla birlikte kaybedilir.",
  "tree": {
   "c1b2": {
    "san": "Bb2+",
    "reply": "h8g8",
    "replySan": "Kg8",
    "next": {
     "b2a1": {
      "san": "Bxa1"
     }
    }
   }
  }
 },
 {
  "id": "sis",
  "title": "Kale Şişi",
  "theme": "sis",
  "rating": 850,
  "goal": {
   "win": 2
  },
  "fen": "8/8/8/4k2q/8/8/R7/K7 w - - 0 1",
  "lesson": "Şiş, değerli taşı önde, daha az değerliyi arkada yakalar. Şah çekilince arkadaki vezir savunmasız kalır.",
  "tree": {
   "a2a5": {
    "san": "Ra5+",
    "reply": "e5d4",
    "replySan": "Kd4",
    "next": {
     "a5h5": {
      "san": "Rxh5"
     }
    }
   }
  }
 },
 {
  "id": "acmaz",
  "title": "Mutlak Açmaz",
  "theme": "acmaz",
  "rating": 950,
  "goal": {
   "win": 1
  },
  "fen": "4k3/pp3ppp/2q5/8/P7/8/5PPP/R3KB2 w - - 0 1",
  "lesson": "Şaha açmaz edilen taş kıpırdayamaz. Saldıran taşın (filin) bir piyonla korunması, veziri kurtarmayı imkânsız kılıyor.",
  "tree": {
   "f1b5": {
    "san": "Bb5"
   }
  }
 },
 {
  "id": "acik-sah",
  "title": "Açık ve Çifte Şah",
  "theme": "acik",
  "rating": 1000,
  "goal": {
   "win": 2
  },
  "fen": "4k3/1q3ppp/8/8/4N3/8/5PPP/4R1K1 w - - 0 1",
  "lesson": "At e hattından çekilince kale şah çeker. At da aynı anda bir şey tehdit ederse rakip ikisine birden cevap veremez. Çifte şah en güçlü türüdür: tek kurtuluş şahı kaçırmaktır.",
  "tree": {
   "e4d6": {
    "san": "Nd6+",
    "reply": "e8d8",
    "replySan": "Kd8",
    "next": {
     "d6b7": {
      "san": "Nxb7+"
     }
    }
   }
  }
 }
];
