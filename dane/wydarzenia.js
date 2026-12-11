/* Wydarzenia i baner strony głównej.
   Ten plik najwygodniej zmieniać w panelu admin.html (przycisk „Pobierz plik”),
   a potem wgrać go na serwer w miejsce starego (folder dane/). */
window.WYDARZENIA = {
  "baner": {
    "tryb": "auto",
    "przypiete": "",
    "dopisek": {
      "pl": "",
      "cs": ""
    }
  },
  "wydarzenia": [
    {
      "id": "turniej-2026",
      "data": "2026-10-24",
      "godzina": "8:00",
      "tytul": {
        "pl": "Turniej w tenisie stołowym",
        "cs": "Turnaj ve stolním tenise"
      },
      "miejsce": {
        "pl": "Dom PZKO",
        "cs": "Dům PZKO"
      },
      "link": "https://www.pzkosuchagorna.cz/wp/pl/2026/09/14/turniej-w-tenisie-stolowym/",
      "plakat": "turniej.jpg",
      "miejscowki": ""
    },
    {
      "id": "mala-czarna-2026",
      "data": "2026-11-21",
      "godzina": "16:00",
      "tytul": {
        "pl": "Spotkanie przy Małej Czarnej",
        "cs": "Setkání u Malé černé"
      },
      "miejsce": {
        "pl": "Dom PZKO + DR (Dom Robotniczy)",
        "cs": "Dům PZKO + DD (Dělnický dům)"
      },
      "link": "https://www.pzkosuchagorna.cz/wp/pl/2026/10/06/spotkanie-przy-malej-czarnej-rezerwacje/",
      "plakat": "",
      "miejscowki": "mc2026"
    },
    {
      "id": "spotkanie-autorskie-2026",
      "data": "2026-11-12",
      "godzina": "17:00",
      "tytul": {
        "pl": "Spotkanie autorskie – Danuta Chlupowa i Władysława Magiera",
        "cs": "Autorské setkání – Danuta Chlupowa a Władysława Magiera"
      },
      "miejsce": {
        "pl": "Świetlica Domu MK PZKO",
        "cs": "Klubovna Domu PZKO"
      },
      "link": "https://www.pzkosuchagorna.cz/wp/pl/2026/10/20/spotkanie-autorskie/",
      "plakat": "spotkanie-autorskie.jpg",
      "miejscowki": ""
    },
    {
      "id": "bal2027",
      "data": "2027-01-23",
      "godzina": "19:00",
      "tytul": {
        "pl": "BAL PZKO 2027",
        "cs": "PLES PZKO 2027"
      },
      "miejsce": {
        "pl": "Dom Robotniczy oraz Dom PZKO Sucha Górna",
        "cs": "Dělnický dům a Dům PZKO Horní Suchá"
      },
      "link": "https://www.pzkosuchagorna.cz/wp/pl/2026/12/01/bal-pzko-2027-miejscowki/",
      "plakat": "bal2027.jpg",
      "miejscowki": "bal2027",
      "sala": {
        "szablon": "dom-robotniczy",
        "cena": 300,
        "kolacja": 300,
        "kolacjaDo": "2027-01-15",
        "email": "miejscowki@pzkosuchagorna.cz",
        "opis": {
          "pl": "Na jedno zamówienie można wykupić miejscówki do jednego stołu. Sprzedaż 1.12.2026–15.1.2027, odbiór biletów w PZKO 12.1.2027, 16:30–18:00. Program: Kapela Smolaři, ZPiT Suszanie, fotobudka, bogata loteria, domowa kuchnia.",
          "cs": "Na jednu objednávku lze zakoupit místenky k jednomu stolu. Prodej 1. 12. 2026 – 15. 1. 2027, vyzvednutí vstupenek v PZKO 12. 1. 2027, 16:30–18:00. Program: Kapela Smolaři, ZPiT Suszanie, fotobudka, bohatá tombola, domácí kuchyně."
        }
      }
    },
    {
      "id": "bal-szkolny-2027",
      "data": "2027-02-12",
      "godzina": "19:00",
      "tytul": {
        "pl": "Bal Szkolny PSP Sucha Górna 2027",
        "cs": "Školní ples ZŠ s PJV Horní Suchá 2027"
      },
      "miejsce": {
        "pl": "Dom Robotniczy Sucha Górna",
        "cs": "Dělnický dům Horní Suchá"
      },
      "link": "https://www.pzkosuchagorna.cz/wp/pl/2026/12/01/bal-szkolny-psp-sucha-gorna-miejscowki-7/",
      "plakat": "",
      "miejscowki": "bal-szkolny-2027",
      "sala": {
        "szablon": "dom-robotniczy",
        "cena": 300,
        "kolacja": 400,
        "kolacjaDo": "",
        "email": "miejscowki@pzkosuchagorna.cz",
        "opis": {
          "pl": "Na jedno zamówienie można wykupić miejscówki do jednego stołu. Pracownicy szkoły: przy stołach nr 1 i 2 miejsca ulgowe (napisz „Ulgowy” w uwagach).",
          "cs": "Na jednu objednávku lze zakoupit místenky k jednomu stolu. Zaměstnanci školy: u stolů č. 1 a 2 zlevněná místa (napište „Zlevněné” do poznámky)."
        }
      }
    }
  ]
};
