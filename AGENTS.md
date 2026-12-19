# Architecture

- Keep Tier 6 ontology coupling in an experiment-scoped runner; live discovery and CVGG must not consume its outputs, so evaluation cannot silently change monitoring behaviour.
- Version the Tier 6 surrogate model and export paired replicate inputs, graphs, seeds and prior provenance, so its results can be audited without claiming real PC or CVGG evaluation.