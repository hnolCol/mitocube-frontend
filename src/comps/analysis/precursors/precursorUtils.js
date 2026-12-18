import _ from "lodash";

/**
 * Utilities to work with precursor data.
 *
 * A precursor tag is the peptide sequence followed by the charge state
 * (e.g. "PEPTIDEK.2"). Precursor abundance rows come from the API as
 * [{ precursor_tag, sample_tag, submission_tag, value }], where value is the
 * log2 intensity of the precursor quantification.
 */

/**
 * Maps a list of precursor abundance rows to a per-precursor intensity object:
 * { precursor_tag: { tag, sequence, intensities: { sample_tag: value } } }
 * Rows not belonging to the given submission are ignored.
 */
export function mapAbundanceRowsToIntensities(rows, submission_tag) {
    const intensitiesByTag = {};
    if (!_.isArray(rows)) return intensitiesByTag;
    rows.forEach(row => {
        if (!_.isString(row?.precursor_tag) || !_.isString(row?.sample_tag)) return;
        if (_.isString(submission_tag) && row.submission_tag !== submission_tag) return;
        if (!intensitiesByTag[row.precursor_tag]) {
            intensitiesByTag[row.precursor_tag] = {
                tag: row.precursor_tag,
                sequence: row.precursor_tag.split(".")[0],
                intensities: {}
            };
        }
        intensitiesByTag[row.precursor_tag].intensities[row.sample_tag] = row.value;
    });
    return intensitiesByTag;
}

/**
 * Computes a Pearson correlation matrix for the given precursors from
 * per-precursor intensity objects (see mapAbundanceRowsToIntensities).
 * Pairs with fewer than 3 shared samples get null.
 *
 * @returns {{ precursor_tags: string[], correlation_matrix: number[][], samples: string[] } | null}
 */
export function computeCorrelationMatrix(precursor_tags, intensityData) {
    const validTags = precursor_tags.filter(tag => intensityData[tag] && intensityData[tag].intensities);
    if (validTags.length < 2) return null;

    const samples = _.uniq(
        validTags.flatMap(tag => Object.keys(intensityData[tag].intensities))
    ).sort();

    const vectors = validTags.map(tag => samples.map(s => intensityData[tag].intensities[s]));

    const correlation_matrix = vectors.map(vecA =>
        vectors.map(vecB => pearsonWithNulls(vecA, vecB))
    );

    return { precursor_tags: validTags, correlation_matrix, samples };
}

function pearsonWithNulls(a, b) {
    const pairs = [];
    for (let i = 0; i < a.length; i++) {
        if (_.isFinite(a[i]) && _.isFinite(b[i])) pairs.push([a[i], b[i]]);
    }
    if (pairs.length < 3) return null;
    const xs = pairs.map(p => p[0]);
    const ys = pairs.map(p => p[1]);
    const meanX = _.mean(xs);
    const meanY = _.mean(ys);
    let num = 0, dx = 0, dy = 0;
    pairs.forEach(([x, y]) => {
        num += (x - meanX) * (y - meanY);
        dx += (x - meanX) ** 2;
        dy += (y - meanY) ** 2;
    });
    const denom = Math.sqrt(dx * dy);
    return denom === 0 ? null : num / denom;
}

/**
 * Strips modification annotations from a peptide sequence so it can be
 * matched against a plain protein sequence. Handles bracketed UniMod-style
 * masses (e.g. M[15.9949], [160.0306]C) and parenthesised mods (+15.99).
 */
export function stripModifications(seq) {
    if (!_.isString(seq)) return "";
    return seq
        .replace(/\[[^\]]*\]/g, "")
        .replace(/\([^)]*\)/g, "")
        .toUpperCase();
}

/**
 * Maps precursor tags to positions on a protein sequence.
 * Returns { tag, sequence, charge, start, end } (1-indexed, inclusive) for
 * every match. Precursors whose sequence is not found are skipped.
 */
export function mapPrecursorsToSequence(precursors, sequence) {
    if (!_.isString(sequence) || !_.isArray(precursors)) return [];
    const plainSequence = sequence.toUpperCase();
    const mapped = [];
    precursors.forEach(precursor => {
        const rawSequence = _.isString(precursor?.sequence)
            ? precursor.sequence
            : _.isString(precursor?.tag) ? precursor.tag.split(".")[0] : null;
        if (!rawSequence) return;
        const precursorSequence = stripModifications(rawSequence);
        if (!precursorSequence) return;
        let startIndex = plainSequence.indexOf(precursorSequence);
        while (startIndex !== -1) {
            mapped.push({
                tag: precursor.tag,
                sequence: rawSequence,
                charge: precursor.charge,
                start: startIndex + 1,
                end: startIndex + precursorSequence.length
            });
            startIndex = plainSequence.indexOf(precursorSequence, startIndex + 1);
        }
    });
    return mapped;
}

/**
 * Per-condition mean log2 intensity and pairwise log2 fold changes.
 * IMPORTANT: values are already log2 intensities, so log2FC = mean_b - mean_a
 * (NOT log2(b/a)), and negative values are valid.
 *
 * @param {string[]} precursor_tags
 * @param {Object} intensityData - { precursor_tag: { intensities: { sample_tag: number } } }
 * @param {Object} sampleToCondition - { sample_tag: conditionLabel }
 * @returns {{ precursor_tags: string[], conditions: string[], means: Object, log2fc: Object } | null}
 */
export function computeConditionRegulation(precursor_tags, intensityData, sampleToCondition) {
    const validTags = precursor_tags.filter(tag => intensityData[tag]?.intensities);
    if (validTags.length === 0) return null;

    const samples = _.uniq(validTags.flatMap(tag => Object.keys(intensityData[tag].intensities))).sort();
    const conditions = _.uniq(samples.map(s => sampleToCondition[s]).filter(c => _.isString(c) && c.length > 0)).sort();
    if (conditions.length < 2) return null;

    const means = {};
    validTags.forEach(tag => {
        means[tag] = {};
        conditions.forEach(cond => {
            const vals = samples
                .filter(s => sampleToCondition[s] === cond)
                .map(s => intensityData[tag].intensities[s])
                .filter(_.isFinite);
            means[tag][cond] = vals.length > 0 ? _.mean(vals) : null;
        });
    });

    const log2fc = {};
    validTags.forEach(tag => {
        log2fc[tag] = {};
        for (let i = 0; i < conditions.length; i++) {
            for (let j = i + 1; j < conditions.length; j++) {
                const a = means[tag][conditions[i]];
                const b = means[tag][conditions[j]];
                const key = `${conditions[j]} vs ${conditions[i]}`;
                log2fc[tag][key] = (_.isFinite(a) && _.isFinite(b)) ? b - a : null;
            }
        }
    });

    return { precursor_tags: validTags, conditions, means, log2fc };
}

/**
 * Decides whether a precursor's intensity pattern across samples is driven by
 * the GROUP (between-group variance of per-sample values exceeds within-group
 * variance) or by individual SAMPLES (the opposite).
 *
 * @returns {Object} { precursor_tag: "group" | "sample" | "none" }
 */
export function computeGroupClustering(precursor_tags, intensityData, sampleToCondition) {
    const out = {};
    precursor_tags.forEach(tag => {
        const intensities = intensityData[tag]?.intensities;
        const samples = intensities
            ? Object.keys(intensities).filter(s => _.isFinite(intensities[s]) && _.isString(sampleToCondition[s]) && sampleToCondition[s].length > 0)
            : [];
        if (samples.length < 2) {
            out[tag] = "none";
            return;
        }
        const groups = _.groupBy(samples, s => sampleToCondition[s]);
        if (Object.keys(groups).length < 2) {
            out[tag] = "none";
            return;
        }
        const allMean = _.mean(samples.map(s => intensities[s]));
        const groupMeans = Object.fromEntries(
            Object.entries(groups).map(([c, ss]) => [c, _.mean(ss.map(s => intensities[s]))])
        );
        const betweenVar = _.mean(Object.values(groupMeans).map(m => (m - allMean) ** 2));
        const withinVar = _.mean(samples.map(s => (intensities[s] - groupMeans[sampleToCondition[s]]) ** 2));
        out[tag] = betweenVar > withinVar ? "group" : "sample";
    });
    return out;
}