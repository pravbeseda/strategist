# Strategist: The Art of Governance

A turn-based strategy game about developing a state. Pick a country on the map of Europe and govern it turn by turn: its people, its treasury and its army, at war and at peace with its neighbours.

**Play it in the browser: [pravbeseda.github.io/strategist](https://pravbeseda.github.io/strategist/)**

The web version can be installed as an app and played offline. The same game runs as a desktop app (Electron) and a mobile app (Capacitor).

## Development

The game is written in TypeScript, with the rules in a framework-free core, the map drawn with PixiJS and the interface in Angular, in a pnpm workspace.

```sh
pnpm install
pnpm --filter @strategist/client start   # the web client on a dev server
pnpm check                               # every quality gate CI runs
```

`AGENTS.md` describes the structure and conventions of the repository.

## Credits

- Icons from [game-icons.net](https://game-icons.net/), under CC BY 3.0; the game's settings name each author. The soldier on the map is from "Plastic soldiers" by rones on [Openclipart](https://openclipart.org/detail/220204/plastic-soldiers), in the public domain.
- Map data from [Natural Earth](https://www.naturalearthdata.com/).
- The income of countries from the [World Bank](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD), under CC BY 4.0.

## License

All rights reserved; see `LICENSE`.
