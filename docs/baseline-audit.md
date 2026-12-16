# Frozen comparison

The legacy report records 209 correct Poor detections out of 2,000 and 1,791 misses at 0.50. Recall is 0.1045 since each Poor record has the same inclusion probability. Precision cannot be reconstructed from this raw matrix alone: Fair and Good records have unequal weights. AP and Brier need the probability array. Run `python -m scripts.audit_baseline` against the original volume before a separate research run.

The existing seed-57 study excludes those 20,000 IDs. Its published 5,000-row test matrix has 675 detections and 825 misses. The two cohorts differ in prevalence. Treat the study as historical evidence; repeated tuning against its results would make the test set development data.

Priority order: isolate a fresh evaluation, improve ranking under inverse weights, test probability calibration and cutoff selection independently, assess geographic transfer, then seek richer longitudinal covariates. The existing split's 0.18 operating point cannot be applied blindly to a different model. Single-vintage associations cannot measure deterioration.
