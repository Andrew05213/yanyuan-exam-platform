import {entities,relations,sources} from "./network.ts";
import {createStarIndex} from "./star-index.ts";
export const queryStars=createStarIndex(entities,relations,sources);

