

import {
    submissionAnalysisAPI,
    submissionTitleAPI,
    submissionLinksAPI,
    submissionSequencesAPI,
    submissionCoreAPI,
    submissionMetatextAPI, submissionPermissionsAPI,
    submissionStateAPI,
    submissionCAAPI,
    submissionCommentAPI,
    submissionCountAPI,
    submissionQuantificationsAPI,
    submissionQueryAPI,
    submissionRankingAPI,
    submissionSamplesAPI,
    submissionUserAPI,
    submissionViewsAPI,
    submissionRunlistAPI,
    submissionProtocolsAPI,
    submissionSummaryAPI
} from "./submission";
import { tokenAuthentication, userLogin, mfaAuthentication, patsAPI, sessionAuthentication } from "./authentication";
import { newsAPI } from "./news";
import { usersViewsAPI, userActiveAPI, userCountAPI, userCoreAPI, userRolesAPI, queryUserByQueryAPI, userEditAPI, userCreateAPI } from "./users";
import { metatextAPI } from "./metatexts";
import { stateAPI } from "./states";
import { attributesModifyAPI, attributesQueryAPI, traitsModifyAPI, traitsQueryAPI, attributesRequestsAPI } from "./attributes";
import { backendInfoAPI, statisticsInfoAPI, keyFiguresInfoAPI } from "./info";
import { impressumAPI } from "./impressum";
import { conditionApplicationAPI } from "./condition_applications";
import genotypes from "@/types/genotypes";
import { genotypesQueryAPI, genotypesModifyAPI, genotypesCAQueryAPI } from "./genotypes";
import { modificationsModifyAPI, modificationsQueryAPI } from "./modifications";
import { proteomesQueryAPI, proteomesPostAPI, proteomesCountAPI, proteomesCustomProteinAPI } from "./proteomes";
import { annotationsModifyAPI, annotationsQueryAPI } from "./annotations";
import { symptomsModifyAPI, symptomsQueryAPI } from "./maintenance/symptoms";
import { sparepartsModifyAPI, sparepartsQueryAPI } from "./maintenance/spareparts";
import { proceduresModifyAPI, proceduresQueryAPI } from "./maintenance/procedures";
import { externalserviceModifyAPI, externalserviceQueryAPI } from "./maintenance/externalservice";
import { sampleCoreAPI, sampleCountAPI, sampleProcessingStatesAPI } from "./samples";
import { researchGroupsQueryAPI } from "./researchgroups";
import { consortiumsAPI, pendingConsortiumShareRequestsAPI, consortiumMembershipRequestsAPI, consortiumTermsAPI } from "./consortiums";
import { collaborationsAPI, messagesAPI } from "./collaborations";
import { ticketsAPI } from "./tickets";
import { maintenanceCoreAPI, maintenanceStatesAPI } from "./maintenance/maintenanceevent";
import { instrumentsCoreAPI, instrumentsCountAPI, instrumentsPermissionsAPI } from "./instruments";
import { featuresCorelationsAPI, featuresDataAPI, featuresInfoAPI ,featuresPairwiseQuantAPI ,featuresProteinsQueryAPI ,featuresQuantificationsAPI , featuresRankingAPI , featuresSequenceAPI , featuresTagAPI, featuresPrecursorsAPI, proteinFavoritesAPI } from "./features";
import { statsAPI } from "./stats";
import { proteomeProjectionAPI } from "./proteomeProjection";
import { submissionStatisticsAPI } from "./submissionStatistics";
import { cyperOpenAIAPI } from "./openai";
import { diseasesQueryAPI, diseasesClinVarAPI } from "./diseases";
import { phenotypeQueryAPI, phenotypeassociationQueryAPI } from "./phenotypes";
import { variantsQueryAPI } from "./variants";
import { crosslinksQueryAPI, externalresourceQueryAPI, externalresourceModifyAPI } from "./crosslinks";
import { protocolsModifyAPI, protocolsQueryAPI } from "./protocols";
import { modularProceduresQueryAPI, modularProceduresModifyAPI, modularProceduresExecuteAPI } from "./modularProcedures";
import { policyAPI } from "./policy";
import { similarSubmissionsAPI } from "./submission";
import { platesAPI } from "./plates";
import { depositionsAPI, depositionRequestsAPI } from "./depositions";
import { yearReportAPI } from "./reports";
import { performanceRunsAPI, qcStandardsAPI } from "./performance";

export const api = {
    annotations : {
        queryAnnotations : annotationsQueryAPI,
        modifyAnnotations : annotationsModifyAPI
    },
    attributes : { 
        queryAttributes : attributesQueryAPI,
        modifyAttributes : attributesModifyAPI,
        requests : attributesRequestsAPI
    },
    traits : {
        queryTraits : traitsQueryAPI,
        modifyTraits : traitsModifyAPI
    },
    genotypes : {
        queryGenotypes : genotypesQueryAPI,
        modifyGenotypes : genotypesModifyAPI,
        queryConditionApplications : genotypesCAQueryAPI
    },
    modifications : {
        queryModifications : modificationsQueryAPI,
        modifyModifications : modificationsModifyAPI
    },
    proteomes : {
        queryProteomes : proteomesQueryAPI,
        postProteome : proteomesPostAPI,
        countProteomes : proteomesCountAPI,
        postCustomProtein : proteomesCustomProteinAPI
    },
    features : {
        correlations : featuresCorelationsAPI,
        data : featuresDataAPI,
        info : featuresInfoAPI,
        pairwiseQuant : featuresPairwiseQuantAPI,
        proteinsQuery: featuresProteinsQueryAPI,
        proteinsFavorite : proteinFavoritesAPI,
        quantifications : featuresQuantificationsAPI,
        ranking : featuresRankingAPI,
        sequence : featuresSequenceAPI,
        precursors : featuresPrecursorsAPI,
        tag : featuresTagAPI
    },
    submissions: {
        core : submissionCoreAPI,
        title : submissionTitleAPI,
        links : submissionLinksAPI,
        sequences : submissionSequencesAPI,
        analysis: submissionAnalysisAPI,
        similar: similarSubmissionsAPI,
        metatexts: submissionMetatextAPI,
        permissions: submissionPermissionsAPI,
        states : submissionStateAPI,
        condition_applications : submissionCAAPI,
        comments : submissionCommentAPI,
        counts : submissionCountAPI,
        quantifications : submissionQuantificationsAPI,
        query : submissionQueryAPI,
        ranking : submissionRankingAPI,
        samples : submissionSamplesAPI,
        users : submissionUserAPI,
        views: submissionViewsAPI,
        protocols : submissionProtocolsAPI,
        runlist : submissionRunlistAPI,
        summary : submissionSummaryAPI
    },
    authentication: {
        login: userLogin,
        token: tokenAuthentication,
        mfa : mfaAuthentication,
        pats : patsAPI,
        session : sessionAuthentication
    },
    condition_applications: conditionApplicationAPI,
    news: newsAPI,
    policy: policyAPI,
    impressum: impressumAPI,
    users: {
        core : userCoreAPI,
        views : usersViewsAPI,
        active : userActiveAPI,
        count : userCountAPI,
        modify : userCoreAPI,
        create : userCreateAPI,
        roles : userRolesAPI,
        queryByQuery : queryUserByQueryAPI,
        edit : userEditAPI

    },
    metatexts: metatextAPI,
    states: stateAPI,
    samples: {
        count: sampleCountAPI,
        core : sampleCoreAPI,
        processingStates : sampleProcessingStatesAPI
    },
    info: { 
        backend : backendInfoAPI,
        statistics : statisticsInfoAPI,
        keyfigures : keyFiguresInfoAPI
    },
    maintenance : {
        core : maintenanceCoreAPI,
        states : maintenanceStatesAPI,
        
        symptoms : {
            querySymptoms : symptomsQueryAPI,
            modifySymptoms : symptomsModifyAPI
        },
        spareparts : {
            querySpareParts : sparepartsQueryAPI,
            modifySpareParts : sparepartsModifyAPI
        },
        procedures : {
            queryMaintenanceProcedures : proceduresQueryAPI,
            modifyMaintenanceProcedures : proceduresModifyAPI
        },
        externalservice : {
            queryExternalService : externalserviceQueryAPI,
            modifyExternalService : externalserviceModifyAPI
        }
    },
    instruments : {
        core : instrumentsCoreAPI,
        count : instrumentsCountAPI,
        permissions : instrumentsPermissionsAPI
    },
    stats : {
        submissionDurations : statsAPI,
        submissions : submissionStatisticsAPI,
        proteomeProjection : proteomeProjectionAPI
    },
    openai : {
        cyper : cyperOpenAIAPI
    },
        
    researchgroups : researchGroupsQueryAPI,

    consortiums : consortiumsAPI,
    consortiumShareRequests : pendingConsortiumShareRequestsAPI,
    consortiumMembershipRequests : consortiumMembershipRequestsAPI,
    consortiumTerms : consortiumTermsAPI,
    collaborations : collaborationsAPI,
    messages : messagesAPI,
    tickets : ticketsAPI,

    diseases : {
        query : diseasesQueryAPI,
        clinvar : diseasesClinVarAPI
    },
    phenotypes : {
        query : phenotypeQueryAPI,
        associations : phenotypeassociationQueryAPI
    },
    protocols: {
        query: protocolsQueryAPI,
        modify : protocolsModifyAPI
    },
    modularProcedures: {
        query: modularProceduresQueryAPI,
        modify: modularProceduresModifyAPI,
        execute: modularProceduresExecuteAPI
    },
    variants : {
        query : variantsQueryAPI
    },
    crosslinks : {
        crosslinks : crosslinksQueryAPI,
        externalresources : externalresourceQueryAPI,
        externalresourcesModify : externalresourceModifyAPI
    } ,
    plates : {
        plates : platesAPI
    } ,
    requests : {
        depositions : depositionsAPI,
        depositionRequests : depositionRequestsAPI
    },
    reports : {
        year : yearReportAPI
    },
    performance : {
        runs : performanceRunsAPI,
        qcStandards : qcStandardsAPI
    }
};