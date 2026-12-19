

const helpSectionStyle = {
    marginTop: "10px",
    padding: "8px 10px",
    border: "1px solid #e9ecef",
    borderRadius: "4px",
    backgroundColor: "#f8f9fa"
};

const helpExampleStyle = {
    marginTop: "6px",
    padding: "8px 10px",
    border: "1px solid #dee2e6",
    borderRadius: "4px",
    backgroundColor: "#fff",
    fontFamily: "monospace",
    fontSize: "12px",
    overflowX: "auto",
    whiteSpace: "pre"
};

function PTMSitesHelp() {
    return (
        <div style={helpSectionStyle}>
            <h4>PTM Site Analytics - How Precursors Collapse to Sites</h4>
            <p>
                Site level features are not uploaded directly: they are computed from the quantifications of the
                <strong> modified precursors</strong> of the submission. Every modified precursor carries its
                modifications as <code>residue+position:unimod id</code> (e.g. <code>T4:21</code> for a phospho
                threonine at peptide position 4, UniMod 21), and each site knows its modification. The collapse
                combines the two via the supporting precursor links.
            </p>

            <details open>
                <summary><strong>Single sites - uniquely assignable precursors</strong></summary>
                <p>
                    A precursor contributes to a site if it carries the <strong>site&apos;s modification at exactly one
                    position</strong>. The multiplicity is counted <strong>per modification</strong>, not per precursor:
                    a precursor with one phosphorylation plus one methionine oxidation (e.g.
                    <code> T4:21</code> and <code>M7:35</code>) still counts as unique evidence for its single phospho
                    site <em>and</em> for its single oxidation site - it merges with the other precursors of both sites.
                </p>
                <div style={helpExampleStyle}>{`precursor PEPTIDEK.2_T4:21            -> site P1_473_PHOSPHO (AKT1 pS473)
precursor PEPTMIDEK.2_T4:21_M7:35     -> site P1_473_PHOSPHO (AKT1 pS473)   ox + phospho merges
precursor PEPTMIDEK.2_M7:35          -> site P1_450_OXIDATION (AKT1 oM450)

site value (sample) = sum of the supporting precursor intensities (default) or their mean`}</div>
                <p>
                    Multiple supporting precursors are aggregated by <strong>sum</strong> (default, the total site
                    intensity) or <strong>mean</strong>. The number of supporting precursors is available per site.
                </p>
            </details>

            <details>
                <summary><strong>Multi-site features - doubly (multiply) modified precursors</strong></summary>
                <p>
                    A precursor carrying the <strong>same modification at multiple positions</strong> (e.g. a doubly
                    phosphorylated peptide, <code>T4:21;S8:21</code>) cannot attribute its intensity to one site. It
                    contributes to <strong>no single site</strong> and instead forms its own
                    <strong> multi-site feature</strong>, e.g. <code>P1_473+489_PHOSPHO</code> displayed as
                    <code> AKT1 pS473+pS489</code>. Multi-site features:
                </p>
                <ul>
                    <li>appear in every analysis (volcano, heatmap) as their own point/row with their own statistics,</li>
                    <li>map to each of their constituent sites, so they can be highlighted together,</li>
                    <li>are often biologically interesting on their own (e.g. processive phosphorylation).</li>
                </ul>
                <div style={helpExampleStyle}>{`precursor PEPTIDEK.2_T4:21_S8:21   -> multi-site feature P1_473+489_PHOSPHO (AKT1 pS473+pS489)
                                      NOT the single sites P1_473_PHOSPHO or P1_489_PHOSPHO`}</div>
                <p>
                    Mixed-modification combinations (e.g. ox + phospho on one precursor) never form their own feature -
                    they merge into the single sites of each of their modifications as described above.
                </p>
            </details>

            <details>
                <summary><strong>Missing values</strong></summary>
                <p>
                    A site has a value for a sample if and only if at least one of its supporting precursors is
                    quantified in that sample. A missing value is the <strong>non-existence of the quantification
                    link</strong> - it is never written as zero or NaN. Missing values then flow into the same
                    imputation handling as in the protein level analyses.
                </p>
            </details>

            <details>
                <summary><strong>Filtering by modification</strong></summary>
                <p>
                    By default all modifications of the submission are combined in one analysis. Site level analyses
                    can be restricted to specific UniMod ids (e.g. <code>21</code> for phosphorylation only) so that
                    e.g. methionine oxidation sites do not mix into a phospho-enrichment analysis. The filter applies
                    to the single sites as well as the multi-site features.
                </p>
            </details>

            <details>
                <summary><strong>Site notation</strong></summary>
                <p>
                    Sites are labeled with the <strong>gene name</strong>, a short modification prefix and the residue
                    and position, e.g. <code>AKT1 pS473</code> (phospho serine 473), <code>AKT1 oM450</code> (oxidized
                    methionine), <code>H3 acK27</code> (acetyl lysine). Multi-site features join their positions:
                    <code> AKT1 pS473+pS489</code>. The prefixes are part of the modification vocabulary and are
                    curated by the administrators; without a prefix the full modification name is used.
                </p>
            </details>

            <details>
                <summary><strong>Uploading modified precursors</strong></summary>
                <p>
                    In the precursor quantification upload, unmodified rows are provided as before. Modified rows
                    additionally list their variable modifications in a <code>modifications</code> column, separated
                    by semicolons, e.g. <code>M7:35</code>, <code>T4:21</code> or <code>T4:21;S8:21</code> for a
                    doubly phosphorylated precursor. Fixed modifications such as carbamidomethylated cysteine do not
                    need to be listed - the sequence is the stripped peptide. The precursor tag is derived on the
                    server from the sequence, the charge state and the modifications (e.g.
                    <code> PEPTIDEK.2_T4:21</code>), so modified and unmodified precursors of the same peptide remain
                    distinct species.
                </p>
            </details>
        </div>
    );
}

function DatasetHelp() {
    return (
        <div>
            <h3>Dataset Help</h3>
            <p>This section provides help and guidance for understanding and using datasets within the application.

            </p>
            <h4>Principal Component Analysis</h4>
            <p>A Principal component analysis is a versatile statistical method for reducing a cases-by-variables data table to its essential features,
                called principal components. Principal components are a few linear combinations of the original variables that maximally explain the variance of all the variables.
                The components are determined with decreasing coverage of variance. Therefore the first component covers most of the variance.</p>
            <p>Here the PCA is calculated and displays the projected data (left scatter plot, e.g. samples) as well as the eigenvalues. (right scatter plot)
                As for other scatter plots, you can use the toolbar on top to customize the chart. 
            </p>

            <PTMSitesHelp />

            {/* <h4>Volcano plot</h4>
            <p>A volcano plot is specific type of a scatter plot which displays the log2 fold change on the x-axis as well as the -log10 transformed p-value from a two-sided t-test on the y-axis. 
                This plot allows the identification of the most regulated proteins (left and right side) with a low p-value (high in -log10 transform).
                By default the False Discovery Rate (FDR) is calculated using the Benjamini-Hochberg correction. But in the future,  you will be able to select the method of choice. 
                The volcano plot allows you to annotate features by clicking on the circles, clicking again removes the label.
            </p>
            <h4>Heatmap</h4>

            
            <h4>MitoMap</h4>
            <p>The MitoMap is based a publicly available database. By default, the MitoCara 3.0 is used for human and mouse samples which contains a hierarchical 
                pathway annotation. Based on this annotations, a  network is build connecting pathways (protein). Notably, if a protein is assigned 
                to multiple pathways of the same hierarchy, then only the most specific connection is shown. You can search for nodes (e.g. pathways and features) which are 
                then highlighted by a greater opacity. 
            </p> */}
        </div>
    )
}

export default DatasetHelp
