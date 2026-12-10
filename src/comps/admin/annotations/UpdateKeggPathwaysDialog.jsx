import { api } from "@/api";
import { useState } from "react";
import _ from "lodash";
import { Dialog } from "@blueprintjs/core";

export function UpdateKeggPathwaysDialog({ isOpen, onClose, onSuccess }) {
    const [message, setMessage] = useState(undefined);

    const { data: proteomes, isLoading: proteomesAreLoading, isError: proteomesAreError, error: proteomesError } =
        api.annotations.queryAnnotations.useGetKeggPathwaysProteomes({}, {
            enabled: isOpen,
        });

    const { mutate: updateKeggPathways, isLoading: isUpdating, isError: updateIsError, error: updateError } =
        api.annotations.modifyAnnotations.useUpdateKeggPathwayAnnotations();

    const update = () => {
        updateKeggPathways({}, {
            onSuccess: (res) => {
                setMessage(_.isString(res?.message) ? res.message : "The KEGG pathway annotation update has been started.");
                if (_.isFunction(onSuccess)) {
                    onSuccess();
                }
            },
            onError: (err) => {
                console.error("Failed to update KEGG pathway annotations", err);
            },
        });
    };

    return (
        <Dialog
            isOpen={isOpen}
            title="Update KEGG Metabolic Pathways"
            onClose={() => { setMessage(undefined); onClose(); }}
            style={{ width: "min(600px,85vw)" }}
            canOutsideClickClose={false}
        >
            <div className="flex flex-column div--expand margin--medium padding--medium gap--medium-small">
                <p className="margin--none-reset">
                    Downloads the metabolic pathways from KEGG for every UniProt reference
                    proteome in the database (custom proteomes such as the ctrl proteome are
                    ignored) and updates the KEGG Pathways annotations (one shared annotation
                    group; each proteome's protein membership is refreshed within the pooled
                    pathway annotations). The download runs in the background and can take
                    several minutes per proteome.
                </p>

                {proteomesAreLoading && <span>Loading proteomes...</span>}

                {proteomesAreError && (
                    <span style={{ color: "red" }}>
                        Could not load proteomes: {_.get(proteomesError, "response.data.detail", proteomesError?.message)}
                    </span>
                )}

                {_.isArray(proteomes) && (
                    <div>
                        <span>Proteomes to update:</span>
                        <ul>
                            {proteomes.map((proteome) => (
                                <li key={proteome}>{proteome}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {isUpdating && <span>Starting update...</span>}

                {message && <span style={{ color: "green" }}>{message}</span>}

                {updateIsError && (
                    <span style={{ color: "red" }}>
                        {_.get(updateError, "response.data.detail", updateError?.message)}
                    </span>
                )}

                <div className="flex row gap--medium-small">
                    <button className="basic-button" onClick={update} disabled={isUpdating || proteomesAreLoading || proteomesAreError}>
                        Start Update
                    </button>
                    <button className="basic-button" onClick={() => { setMessage(undefined); onClose(); }}>
                        Close
                    </button>
                </div>
            </div>
        </Dialog>
    );
}
