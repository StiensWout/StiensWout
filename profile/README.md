# Profile artwork

The existing Profile action runs `node profile/generate.mjs dist` on pushes to main and daily. Only a complete build replaces the images on the output branch. The generator needs Node 22 or later and no packages. Supply `GITHUB_TOKEN` through the environment for a live build. Run `node --test profile/profile.test.mjs` for offline checks.

The skyline lights 112 windows in chronological order using GitHub’s contribution levels. The original drawing and its window positions are in `art/brussels.png` and `art/windows.json`.

The tram shows my merged T3 Code pull requests. Searches stay within the two public repositories. Date ranges split until GitHub can return every T3 Code result. The generator verifies each PR and the overall count before publishing. Each T3 Code PR gets one column from its title prefix and one row from its first scope. Missing or unknown scopes use changed source paths. Changes spanning areas count as Shared. A dot means zero. GitHub selects the theme with its light and dark link fragments. Each picture selects a parked tram for reduced motion. Keeping these choices separate prevents an explicit GitHub theme from overriding the motion preference.

Mr. Streamer counts my merged PRs and public installer downloads across stable and prerelease builds. Downloads can include multiple installs by the same person.

The SVG templates hold the illustrations and fixed labels. Numeric outlines keep the figures aligned on machines without Lato installed. Their license is in [art/OFL.txt](art/OFL.txt). The README buttons are self-contained SVGs.
