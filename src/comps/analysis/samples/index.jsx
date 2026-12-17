import hooks from "@mitocube/api-hooks";
import { useOutletContext } from "react-router";
import { useMemo, useState } from "react";
import { Callout, Button } from "@blueprintjs/core";
import { OptionButton } from "@/comps/core/base/buttons/OptionButton";
import { useQueryClient } from "@tanstack/react-query";
import { SamplesContainer } from "./SampleContainer";
import { SamplesTable } from "./SamplesTable";
import { EditSubmissionSamplesDialog } from "./EditSampleDialog";
import { SampleProcessingStateSelect } from "./SampleProcessingState";
import { SubmissionProcessingStateStats } from "./ProcessingStateStats";
import { SubmissionProcessingStateSummary } from "./ProcessingStateSummary";
import { isUserAtLeast, CURATOR_ROLE } from "@/comps/modularprocedures/Shared";
import _ from "lodash";
import { api } from "@/api";


export function SubmissionSamples() {
    const { submission_tag, authenticationStatus } = useOutletContext();
    const queryClient = useQueryClient();
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [view, setView] = useState("cards");
    const [updateTrigger, setUpdateTrigger] = useState(undefined);
    const [selectedSampleTags, setSelectedSampleTags] = useState([]);
    const [selectedStateTag, setSelectedStateTag] = useState(undefined);

    const isCurator = isUserAtLeast(_.get(authenticationStatus, "role"), CURATOR_ROLE);
    const { data: sample_tags } = api.submissions.samples.useGetSubmissionSampleTags(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 600000 }
    );

    const { mutate: setSampleProcessingState, isLoading: isSettingState } = api.samples.processingStates.useSetSampleProcessingState({
        onSuccess: () => {
            setSelectedSampleTags([]);
            setSelectedStateTag(undefined);
            queryClient.invalidateQueries({ queryKey: ["getSampleProcessingState"] });
            queryClient.invalidateQueries({ queryKey: ["getSubmissionSampleProcessingStates"] });
            queryClient.invalidateQueries({ queryKey: ["getSubmissionProcessingStateCounts"] });
        }
    });

    const toggleSelectSample = (sample_tag) => {
        setSelectedSampleTags(prev => prev.includes(sample_tag)
            ? prev.filter(tag => tag !== sample_tag)
            : [...prev, sample_tag]);
    };

    const selectAllSamples = () => {
        setSelectedSampleTags(prev => _.isEqual(prev, sample_tags) ? [] : (_.isArray(sample_tags) ? [...sample_tags] : []));
    };

    const applyProcessingState = () => {
        if (!_.isArray(selectedSampleTags) || selectedSampleTags.length === 0 || !_.isNumber(selectedStateTag)) return;
        setSampleProcessingState({ sample_tags: selectedSampleTags, state: selectedStateTag });
    };

    const { data: permissions } = api.submissions.permissions.useGetSubmissionPermissionsByTag(
        { tag: submission_tag },
        { enabled: _.isString(submission_tag), staleTime: 60000 }
    );

    const canEdit = permissions?.edit === true;

    const { refetch: refetchExport } = api.samples.core.useGetSamplesExport(
        { tag: submission_tag },
        { enabled: false }
    );

    const { data: samplesFull } = api.submissions.samples.useGetSubmissionSamplesFull(
        { tag: submission_tag },
        { enabled: _.isString(submission_tag), staleTime: 60000 }
    );

    const replicateByTag = useMemo(() => new Map(
        (_.isArray(samplesFull) ? samplesFull : []).map((s) => [s.tag, s.replicate])
    ), [samplesFull]);

    const lostSamples = _.isArray(samplesFull)
        ? samplesFull.filter((s) => s?.lost === true)
        : [];

    const handleDownload = async () => {
        const { data } = await refetchExport();
        if (!_.isArray(data) || data.length === 0) return;

        const columns = _.uniq(data.flatMap(row => Object.keys(row)));
        const fixedColumns = ["sample_name", "sample_tag", "replicate", "genotype"];
        const orderedColumns = [
            ...fixedColumns.filter(c => columns.includes(c)),
            ...columns.filter(c => !fixedColumns.includes(c))
        ];

        const lines = [
        orderedColumns.join("\t"),
        ...data.map(row => orderedColumns.map(col => row[col] ?? "").join("\t"))
        ];

        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${submission_tag}_samples.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    const handleClose = (e, updated = false) => {
        setIsEditOpen(false);
        if (updated) {
            setUpdateTrigger(Math.random()); // Trigger a re-render of the SamplesContainer to fetch updated data
        }
    };  

    return (
        <div className="flex flex-column">
        <h2>Samples</h2>
        <div style={{ display: "flex", alignItems: "center", marginBottom: "0.5rem" }}>
            <div>Submission tag: <strong>{submission_tag}</strong></div>
        </div>
        <SubmissionProcessingStateSummary submission_tag={submission_tag} />
        {lostSamples.length > 0 ? (
            <Callout
                intent="warning"
                icon="warning-sign"
                style={{ width: "80%", marginBottom: "0.5rem" }}
            >
                <strong>{lostSamples.length} lost {lostSamples.length === 1 ? "sample" : "samples"}</strong>{" "}
                in this submission: {lostSamples.map((s) => s.tag).join(", ")}. Lost samples are
                ignored in statistical analysis.
            </Callout>
        ) : null}
        <div style={{ width: "80%", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <div className="flex center-items">
                <OptionButton isSelected={view === "cards"} onClick={() => setView("cards")}>
                    <span>Cards</span>
                </OptionButton>
                <OptionButton isSelected={view === "table"} onClick={() => setView("table")}>
                    <span>Compact table</span>
                </OptionButton>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
                <button className="basic-button--small" onClick={handleDownload}>Download</button>
                {canEdit && (
                    <button className="basic-button--small" onClick={() => setIsEditOpen(true)}>Edit Samples</button>
                )}
            </div>
        </div>
            {isCurator ? (
                <div style={{ width: "85%", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                    <Button small text={_.isEqual(selectedSampleTags, sample_tags) && _.isArray(sample_tags) && sample_tags.length > 0 ? "Deselect all" : "Select all"} onClick={selectAllSamples} />
                    <SampleProcessingStateSelect value={selectedStateTag} onChange={setSelectedStateTag} />
                    <Button small intent="primary" text={`Set state (${selectedSampleTags.length})`}
                        disabled={selectedSampleTags.length === 0 || !_.isNumber(selectedStateTag)}
                        loading={isSettingState} onClick={applyProcessingState} />
                </div>
            ) : null}
            <SubmissionProcessingStateStats submission_tag={submission_tag} />
            {view === "table" ? (
                <SamplesTable
                    key={updateTrigger}
                    submission_tag={submission_tag}
                    samplesFull={samplesFull}
                    allowStateChange={isCurator}
                    selectable={isCurator}
                    selectedSampleTags={selectedSampleTags}
                    onToggleSelectSample={toggleSelectSample}
                />
            ) : (
                <SamplesContainer
                    updateTrigger={updateTrigger}
                    submission_tag={submission_tag}
                    replicateByTag={replicateByTag}
                    allowStateChange={isCurator}
                    selectable={isCurator}
                    selectedSampleTags={selectedSampleTags}
                    onToggleSelectSample={toggleSelectSample}
                />
            )}
            <EditSubmissionSamplesDialog
                submission_tag={submission_tag}
                isOpen={isEditOpen}
                onClose={handleClose}
            />
        </div>
    );
}
