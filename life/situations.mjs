// Stable content IDs for future authored packs. These are editorial categories, not save variables.
export const SUBJECTS=Object.freeze({
 A:['match_success','match_failure','injury','transfer','media','fans','team_conflict','coach','friends','romance','family','finance','achievement','career'],
 B:['school','career','achievement','failure','friends','romance','family','health','finance','concern','life_event'],
 C:['meeting','promise','shared_experience','memory','misunderstanding','conflict','reconciliation','affection','relationship','jealousy','expectations','future'],
 D:['politics','society','economy','culture','sport','celebrity','trend','technology','era'],
 E:['greeting','hobby','food','fashion','film','music','values','childhood','imagination','humor','daily']
});
export const MOTIVES=['social','information','self_expression','emotional_need','care','develop_relation','maintain_relation','insecurity','adjust_relation','practical','strategic','obligation'];
export const APPRAISALS=['interest','affection','care','recognition','trust','closeness','difference','indifference','rejection','disrespect','control','threat','distrust','exploitation','neutral','uncertainty','discomfort'];
export const REACTIONS=['accept','support','expand','oppose','correct','defend','attack','adjust','hold','switch','avoid','end'];
export const FLOW=['maintain','deepen','expand','associate','reverse','return','switch','interrupt','defer','end'];
export const EXPRESSION={
 strategy:['direct','indirect','conceal','probe','avoid','reverse'],
 strength:['restrained','normal','exaggerated'],
 technique:['plain','hint','humor','metaphor','irony','satire','rhetorical','omission','euphemism'],
 tone:['warm','playful','serious','cool','sharp','shy','formal'],
 nonverbal:['none','smile','pause','sigh','gaze','silence']
};
export const DISCLOSURE=['public','daily','opinion','concern','deep_emotion','secret'];
export const INTERVENTION=['automatic','opinion','decision'];
export const ACTIONS=['direct','indirect','probe','conditional','delay','substitute','suppress','abandon'];
export const EMOTIONS=['joy','anger','sorrow','pleasure','love','aversion','desire'];
export const DOMAIN=['social','romance','career','family','finance','school','general'];
export const PACK_WEIGHTS={story:50,interest:30,era:20};
// Full semantic response blocks are authored later. A pattern specifies content, not wording.
export const PATTERNS=[
 {id:'light_ack',reaction:'accept',flow:'maintain',depth:1,beats:['acknowledge','acknowledge']},
 {id:'celebrate',reaction:'support',flow:'expand',depth:2,beats:['recognize_achievement','celebrate','invite_details']},
 {id:'comfort',reaction:'support',flow:'deepen',depth:3,beats:['acknowledge_emotion','offer_presence','optional_question']},
 {id:'practical_help',reaction:'correct',flow:'expand',depth:2,beats:['identify_problem','offer_option','respect_decision']},
 {id:'clarify',reaction:'expand',flow:'maintain',depth:1,beats:['state_uncertainty','ask_clarification']},
 {id:'disagree_with_care',reaction:'oppose',flow:'maintain',depth:2,beats:['acknowledge_feeling','explain_difference','respect_decision']},
 {id:'share_experience',reaction:'expand',flow:'associate',depth:3,beats:['connect_experience','share_relevant_memory','return_to_other']},
 {id:'explain_boundary',reaction:'defend',flow:'defer',depth:2,beats:['name_discomfort','state_boundary','defer']},
 {id:'confront',reaction:'attack',flow:'maintain',depth:3,beats:['state_observed_fact','express_hurt','ask_explanation']},
 {id:'repair',reaction:'adjust',flow:'return',depth:3,beats:['acknowledge_harm','apology_or_compromise','check_readiness']},
 {id:'wait',reaction:'hold',flow:'defer',depth:1,beats:['acknowledge','reserve_judgment']},
 {id:'lighten',reaction:'switch',flow:'switch',depth:1,beats:['acknowledge','offer_new_topic']},
 {id:'withdraw',reaction:'avoid',flow:'interrupt',depth:1,beats:['decline_topic','leave_space']},
 {id:'farewell',reaction:'end',flow:'end',depth:1,beats:['close','farewell']},
 {id:'explore_affection',reaction:'expand',flow:'deepen',depth:3,beats:['acknowledge_signal','gentle_probe','respect_uncertainty']},
 {id:'recall',reaction:'expand',flow:'associate',depth:3,beats:['recall_known_fact','connect_present','invite_if_welcome']}
];
export const OUTCOME_INPUT={
 support:{group:'E',topic:'daily',tags:['care','interest'],clarity:85},
 chat:{group:'E',topic:'daily',tags:['interest','closeness'],clarity:80},
 respect:{group:'E',topic:'daily',tags:['recognition'],clarity:80},
 dismiss:{group:'C',topic:'conflict',tags:['indifference','rejection'],clarity:85},
 kept:{group:'C',topic:'promise',tags:['trust','care'],clarity:95},
 missed:{group:'C',topic:'promise',tags:['indifference','distrust'],clarity:70},
 apology:{group:'C',topic:'reconciliation',tags:['care','recognition'],clarity:85},
 declined:{group:'C',topic:'meeting',tags:['neutral'],clarity:95},
 proposal_declined:{group:'C',topic:'meeting',tags:['rejection'],clarity:80},
 cancelled:{group:'C',topic:'promise',tags:['uncertainty'],clarity:75},
 accepted:{group:'C',topic:'meeting',tags:['interest'],clarity:90},
 conflict:{group:'C',topic:'conflict',tags:['difference','disrespect'],clarity:70},
 shared_interest:{group:'E',topic:'hobby',tags:['interest','closeness'],clarity:85},
 jealousy:{group:'C',topic:'jealousy',tags:['threat','distrust'],clarity:60},
 reassure:{group:'C',topic:'expectations',tags:['care','trust'],clarity:80},
 betrayal:{group:'C',topic:'conflict',tags:['distrust','disrespect'],clarity:90},
 romantic_interest:{group:'C',topic:'affection',tags:['affection','interest'],clarity:85}
};

