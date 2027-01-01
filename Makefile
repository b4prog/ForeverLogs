# Every project task lives here. Run `make` to list them.

.DEFAULT_GOAL := help

# npm rewrites this file on every install, so it shows whether the dependencies are up to date.
MODULES := node_modules/.package-lock.json

# The folder of the logs for `make check-logs`. Git ignores it.
LOGS ?= WoWCombatLog

# The boss for `make boss-spells`, by the number that the logs have for it.
BOSS ?=

# What `make unknown-effects` looks for: a part of a name or the ID of a spell. Without it, the list has everything.
FIND ?=

# How much `make version` raises the version: patch, minor or major.
PART ?=

.PHONY: help
help: ## List the available tasks
	@awk 'BEGIN { FS = ":.*## " } /^[a-z-]+:.*## / { printf "  make %-18s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

$(MODULES): package.json package-lock.json
	npm ci
	@touch $@

.PHONY: install
install: $(MODULES) ## Install the dependencies

.PHONY: viewer
viewer: $(MODULES) ## Build the page that shows a shared log into dist-viewer/
	npx ng run forever-logs:viewer
	node tools/build-viewer.mjs

# The site has the viewer among its files. While this runs, a change does not reach the viewer.
.PHONY: start
start: viewer ## Serve the site on http://localhost:4200 and reload on changes
	npx ng serve

.PHONY: build
build: viewer ## Build the site into dist/
	npx ng build

.PHONY: test
test: $(MODULES) ## Run the unit tests once
	npx ng test --watch=false

.PHONY: test-watch
test-watch: $(MODULES) ## Run the unit tests again on every change
	npx ng test --watch=true

.PHONY: test-browser
test-browser: build ## Test the built site in Google Chrome
	npx tsc --project browser-tests
	npx playwright test --config browser-tests

.PHONY: screenshots
screenshots: build ## Take the pictures of the README again
	npx playwright test --config browser-tests/screenshots.config.ts

.PHONY: lint
lint: $(MODULES) ## Report code problems
	npx eslint . --max-warnings=0

.PHONY: lint-fix
lint-fix: $(MODULES) ## Fix the code problems that ESLint can fix
	npx eslint . --max-warnings=0 --fix

.PHONY: format
format: $(MODULES) ## Format every file
	npx prettier --write .

.PHONY: format-check
format-check: $(MODULES) ## Report files that are not formatted
	npx prettier --check .

.PHONY: boss-list
boss-list: $(MODULES) ## Write the list of what the site knows about each boss
	node tools/list-bosses.mjs

.PHONY: boss-list-check
boss-list-check: $(MODULES) ## Report if the list of the bosses is out of date
	node tools/list-bosses.mjs --check

.PHONY: defense-list
defense-list: $(MODULES) ## Write the list of what protects players
	node tools/list-defenses.mjs

.PHONY: defense-list-check
defense-list-check: $(MODULES) ## Report if the list of what protects players is out of date
	node tools/list-defenses.mjs --check

.PHONY: check
check: format-check boss-list-check defense-list-check lint test build test-browser ## Run everything that CI runs

# Only the version changes, so nothing has to be installed again.
.PHONY: version
version: $(MODULES) ## Raise the version of the app by PART=patch, minor or major
	npm version "$(PART)" --no-git-tag-version
	@touch $(MODULES)

.PHONY: check-logs
check-logs: ## List the tries in your own logs and report problems
	node tools/check-logs.mjs "$(LOGS)"

.PHONY: boss-spells
boss-spells: ## List the spells of a boss in your own logs
	node tools/list-boss-spells.mjs "$(LOGS)" "$(BOSS)"

.PHONY: unknown-effects
unknown-effects: ## List the spells in your own logs that the list of what protects players lacks
	node tools/list-unknown-effects.mjs "$(LOGS)" "$(FIND)"

.PHONY: spell-icons
spell-icons: $(MODULES) ## Add the spells of your own logs and of the defenses to the list of icons
	node tools/find-spell-icons.mjs "$(LOGS)"
	npx prettier --write src/app/spell-icon/spell-icons.json

.PHONY: clean
clean: ## Remove every generated file, dependencies included
	rm -rf .angular coverage dist dist-viewer node_modules out-tsc test-results
