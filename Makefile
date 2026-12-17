SHELL := bash
.ONESHELL:

db/migrate:
	npm run migrate-latest -w server

db/check-kysely:
ifndef CI
	npm run db:generate-types -w server
	npm run postdb:generate-types -w server
	npm run db:verify-types -w server
else
	npm run migrate-latest -w server
	npm run db:verify-types -w server -- --url postgres://postgres:postgres@localhost/maestro
endif

server/lint:
ifndef CI
	npm run lint -w server
else
	npm run lint:verify -w server
endif

docs/all:
	cd docs && $(MAKE) all
docs/archi:
	cd docs && $(MAKE) archi
docs/dai-flow:
	cd docs && $(MAKE) dai-flow
docs/dai-flow-module-labo:
	cd docs && $(MAKE) dai-flow-module-labo
rai-flow:
	cd docs && $(MAKE) rai-flow
rai-flow-module-labo:
	cd docs && $(MAKE) rai-flow-module-labo
flow-sans-edi-sacha:
	cd docs && $(MAKE) flow-sans-edi-sacha
database:
	cd docs && $(MAKE) database
