import { api } from "@/api";
import { useState } from "react";
import _ from "lodash";
import { Dialog } from "@blueprintjs/core";

export function UpdateReactomePathwaysDialog({ isOpen, onClose, onSuccess }) {
    const [message, setMessage] = useState(undefined);

    const { data: proteomes, isLoading: proteomesAreLoading, isError: proteomesAreError, error: proteomesError } =
        api.annotations.queryAnnotations.useGetReactomeProteomes({}, {
            enabled: isOpen,
        });

    const { mutate: updateReactomePathways, isLoading: isUpdating, isError: updateIsError, error: updateError } =
        api.annotations.modifyAnnotations.useUpdateReactomePathwayAnnotations();

    const update = () => {
        updateReactomePathways({}, {
            onSuccess: (res) => {
                setMessage(_.isString(res?.message) ? res.message : "The Reactome pathway annotation update has been started.");
                if (_.isFunction(onSuccess)) {
                    onSuccess();
                }
            },
            onError: (err) => {
                console.error("Failed to update Reactome pathway annotations", err);
            },
        });
    };

    return (
        <Dialog
            isOpen={isOpen}
            title="Update Reactome Pathways"
            onClose={() => { setMessage(undefined); onClose(); }}
            style={{ width: "min(600px,85vw)" }}
            canOutsideClickClose={false}
        >
            <div className="flex flex-column div--expand margin--medium padding--medium gap--medium-small">
                <p className="margin--none-reset">
                    Downloads the pathways from Reactome for every UniProt reference
                    proteome in the database (custom proteomes such as the ctrl proteome are
                    ignored) and updates the Reactome Pathways annotations (one shared
                    annotation group; each proteome's protein membership is refreshed within
                    the pooled pathway annotations). The annotations are only written after
                    the download succeeded for all selected proteomes; a failed download
                    leaves the annotations unchanged. The download runs in the background
                    and can take several minutes.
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
