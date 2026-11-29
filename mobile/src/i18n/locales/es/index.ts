import common from "./common.json";
import apiErrors from "./apiErrors.json";
import auth from "./auth.json";
import extras from "./extras.json";
import fields from "./fields.json";
import fasting from "./fasting.json";
import forms from "./forms.json";
import lib from "./lib.json";
import nutrition from "./nutrition.json";
import onboarding from "./onboarding.json";
import screens from "./screens.json";
import weekly from "./weekly.json";
import steps from "./steps.json";
import challenges from "./challenges.json";
import care from "./care.json";
import calendar from "./calendar.json";

export default { common, lib, auth, apiErrors, fields, onboarding, nutrition, screens, forms, ...fasting, ...extras, ...weekly, ...steps, ...challenges, ...care, ...calendar };
