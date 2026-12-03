package com.petcarenexus.integration.triage;

import java.util.List;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Deterministic clinical keyword / red-flag classifier.
 *
 * <p>Used when Gemini is not configured, fails, or returns something unusable, and always run as a
 * safety floor so an AI answer can never downgrade a recognised emergency. Rules are evaluated in
 * order: EMERGENCY first, then URGENT, then ROUTINE. Negations ("not bleeding") are deliberately not
 * interpreted: when in doubt, this classifier escalates.
 */
public final class TriageRuleClassifier {

    public static final String DISCLAIMER =
            "PetCare Nexus triage is general guidance only and is not a veterinary diagnosis. "
                    + "A licensed veterinarian must examine your pet in person. If your pet gets worse, "
                    + "contact a vet or an emergency clinic right away.";

    private record Ctx(String text, String duration) {}

    private record Template(
            String urgency,
            String specialty,
            String summary,
            List<String> causes,
            List<String> actions,
            List<String> redFlags) {}

    private record Rule(Predicate<Ctx> matches, Template template) {}

    private static Predicate<Ctx> any(String regex) {
        Pattern pattern = Pattern.compile(regex, Pattern.CASE_INSENSITIVE);
        return ctx -> pattern.matcher(ctx.text()).find();
    }

    private static Predicate<Ctx> durationOfDays() {
        return ctx -> ctx.duration().contains("day");
    }

    private static Predicate<Ctx> longDuration() {
        return ctx -> ctx.duration().contains("more than 3");
    }

    // ---------------------------------------------------------------- EMERGENCY templates

    private static final String EC = "Emergency Care";

    private static final Template RESPIRATORY = new Template(
            "EMERGENCY", EC,
            "{Pet} may not be getting enough oxygen. Breathing problems can worsen within minutes and need a veterinarian immediately.",
            List.of("A problem with the airway or lungs", "A heart-related problem", "Heatstroke or a severe allergic reaction"),
            List.of("Go to the nearest emergency veterinary clinic now.",
                    "Call ahead so the team can prepare for {pet}.",
                    "Keep {pet} calm, cool and in fresh air.",
                    "Do not give food, water or medication."),
            List.of("Blue, grey or very pale gums", "Open-mouth breathing with a stretched neck", "Collapse or being unable to stand"));

    private static final Template NEURO = new Template(
            "EMERGENCY", EC,
            "Seizures, collapse or loss of responsiveness are emergencies. {Pet} needs to be seen by a veterinarian right away.",
            List.of("A neurological problem", "Low blood sugar or another metabolic problem", "Toxin exposure or a heart rhythm problem"),
            List.of("Go to the nearest emergency veterinary clinic now.",
                    "Keep {pet} away from stairs, water and sharp objects, and do not put your hands near the mouth.",
                    "Note how long the episode lasted and what happened just before it."),
            List.of("A seizure lasting more than 3 minutes or repeating", "Not waking up or not responding to you", "Trouble breathing"));

    private static final Template TOXIN = new Template(
            "EMERGENCY", EC,
            "Possible poisoning or toxic ingestion can be life-threatening even before symptoms show. {Pet} should be seen by a veterinarian now.",
            List.of("Ingestion of a food or substance that is toxic to pets", "Exposure to a household chemical, plant or medication"),
            List.of("Call or go to an emergency veterinary clinic now, even if {pet} looks fine.",
                    "Bring the packaging or a photo of what was eaten, and note roughly how much and when.",
                    "Do not induce vomiting unless a veterinarian tells you to."),
            List.of("Vomiting, drooling or tremors", "Weakness, wobbliness or collapse", "Pale gums or a racing heartbeat"));

    private static final Template BLEEDING = new Template(
            "EMERGENCY", EC,
            "Heavy or uncontrolled bleeding can quickly become life-threatening. {Pet} needs emergency veterinary care now.",
            List.of("A deep wound or injury", "A problem with blood clotting", "Internal injury"),
            List.of("Go to the nearest emergency veterinary clinic now.",
                    "Apply firm, steady pressure with a clean cloth and do not remove it if it soaks through; add more on top.",
                    "Keep {pet} as still and calm as possible."),
            List.of("Pale or white gums", "Weakness or collapse", "Bleeding that soaks through the cloth"));

    private static final Template BLOAT = new Template(
            "EMERGENCY", EC,
            "A swollen belly, or retching with nothing coming up, can signal a twisted stomach, which is fatal without surgery. {Pet} needs emergency care now.",
            List.of("Stomach bloating or twisting", "A blockage in the digestive tract", "Fluid or gas build-up in the abdomen"),
            List.of("Go to the nearest emergency veterinary clinic immediately and call ahead.",
                    "Do not give food, water or home remedies.",
                    "Keep {pet} calm and avoid pressing on the belly."),
            List.of("A hard, swollen or tight belly", "Unproductive retching or heavy drooling", "Restlessness, pale gums or collapse"));

    private static final Template URINARY = new Template(
            "EMERGENCY", EC,
            "Being unable to pass urine can become life-threatening within hours, especially in male cats. {Pet} needs emergency veterinary care now.",
            List.of("A urinary blockage", "Bladder stones or severe inflammation"),
            List.of("Go to an emergency veterinary clinic now.",
                    "Do not wait overnight to see if it passes.",
                    "Note when {pet} last passed urine."),
            List.of("Repeated straining with little or no urine", "Crying out, vomiting or hiding", "A hard, painful belly"));

    private static final Template TRAUMA = new Template(
            "EMERGENCY", EC,
            "Serious trauma can cause injuries that are not visible from the outside. {Pet} needs to be examined by a veterinarian immediately.",
            List.of("Broken bones or internal injury", "Head or spinal injury", "Shock or heat-related illness"),
            List.of("Go to the nearest emergency veterinary clinic now.",
                    "Move {pet} as little as possible and support the body if you must lift.",
                    "Keep {pet} warm, or cool if overheated, and call ahead."),
            List.of("Pale gums or fast, shallow breathing", "Unable to stand or walk", "Bleeding, or a swollen or rigid belly"));

    // ---------------------------------------------------------------- URGENT templates

    private static final Template GI = new Template(
            "URGENT", "Internal Medicine",
            "Ongoing vomiting or diarrhea, especially with blood or lasting a day or more, can lead to dehydration. {Pet} should see a vet today.",
            List.of("A stomach or intestinal upset or infection", "Something eaten that does not agree with {pet}", "A more serious digestive or organ problem"),
            List.of("Contact a veterinarian today.",
                    "Offer small amounts of water often; do not force food or water.",
                    "Do not give human medication.",
                    "Note how often it happens and what it looks like."),
            List.of("Blood in vomit or stool", "Repeated vomiting that will not stop", "Extreme tiredness, a swollen belly or pale gums"));

    private static final Template APPETITE = new Template(
            "URGENT", "Internal Medicine",
            "Loss of appetite with low energy needs prompt attention. {Pet} should be checked by a vet today.",
            List.of("An infection or fever", "A stomach, liver or kidney problem", "Pain or discomfort"),
            List.of("Contact a veterinarian today.",
                    "Keep fresh water available.",
                    "Keep {pet} warm and resting somewhere quiet.",
                    "Do not give human medication."),
            List.of("Refusing water as well as food", "Vomiting or diarrhea", "Unable to stand, pale gums or trouble breathing"));

    private static final Template FEVER = new Template(
            "URGENT", "Internal Medicine",
            "A suspected fever can point to infection or illness. {Pet} should be checked by a vet today.",
            List.of("An infection", "An inflammatory problem", "Heat-related illness"),
            List.of("Contact a veterinarian today.",
                    "Offer fresh water and keep {pet} in a cool, quiet place.",
                    "Do not give human fever medication."),
            List.of("Panting heavily or collapsing", "Stiff, shaking body or seizures", "Not drinking"));

    private static final Template ORTHO = new Template(
            "URGENT", "Orthopedics",
            "Limping or leg pain should be examined, because a sprain and a fracture can look alike. {Pet} should see a vet today.",
            List.of("A sprain, strain or joint problem", "A fracture or ligament injury", "A cut or object in the paw"),
            List.of("Contact a veterinarian today.",
                    "Limit running and jumping, and keep {pet} on a leash outdoors.",
                    "Do not give human pain medication."),
            List.of("Not putting any weight on the leg", "A swollen, deformed or hot limb", "Crying out when touched"));

    private static final Template PAIN = new Template(
            "URGENT", "Internal Medicine",
            "Signs of pain mean something is wrong. {Pet} should be checked by a vet today.",
            List.of("An injury or inflammation", "A digestive, urinary or dental problem", "Another source of internal discomfort"),
            List.of("Contact a veterinarian today.",
                    "Keep {pet} calm and handle gently.",
                    "Do not give human pain medication."),
            List.of("Crying out, hiding or aggression when touched", "Not eating or drinking", "Trouble breathing or collapse"));

    private static final Template EYE = new Template(
            "URGENT", "Ophthalmology",
            "Eye problems can worsen quickly and may threaten sight. {Pet} should be seen by a vet today.",
            List.of("An eye injury or scratch", "An eye infection or allergy", "Increased pressure or inflammation inside the eye"),
            List.of("Contact a veterinarian today.",
                    "Stop {pet} from rubbing or pawing the eye; a cone or soft barrier can help.",
                    "Do not put human eye drops in the eye."),
            List.of("An eye that is bulging, cloudy or held shut", "Thick yellow or green discharge", "Obvious pain or sudden vision loss"));

    private static final Template EAR = new Template(
            "URGENT", "Internal Medicine",
            "Ear problems and a head tilt can be painful and sometimes involve balance. {Pet} should be checked by a vet today.",
            List.of("An ear infection", "Mites or a foreign object in the ear", "A balance or neurological problem"),
            List.of("Contact a veterinarian today.",
                    "Do not put drops or cleaners in the ear before it has been examined.",
                    "Keep {pet} from scratching the ear."),
            List.of("Loss of balance or circling", "Eyes flicking side to side", "Swelling, pus or a strong smell"));

    private static final Template PERSISTENT = new Template(
            "URGENT", "General Practice",
            "Symptoms that last more than three days should not be left to resolve on their own. {Pet} should be checked by a vet soon.",
            List.of("A condition that needs examination or tests", "An infection or chronic problem"),
            List.of("Book a veterinary visit within the next day or two.",
                    "Write down when the symptoms started and any changes.",
                    "Bring a list of what {pet} eats and any medication."),
            List.of("Not eating or drinking", "New vomiting or diarrhea", "Trouble breathing or collapse"));

    // ---------------------------------------------------------------- ROUTINE templates

    private static final Template SKIN = new Template(
            "ROUTINE", "Dermatology",
            "Mild itching or skin changes can usually be checked at a routine visit. Monitor {pet} and note any changes.",
            List.of("Fleas, ticks or mites", "An allergy to food or the environment", "A skin infection or dry skin"),
            List.of("Book a routine checkup.",
                    "Check {pet}'s skin and coat for fleas, redness or sores.",
                    "Avoid human shampoos or creams unless a vet advises them."),
            List.of("Open sores, swelling or a bad smell", "Itching so intense that {pet} cannot rest", "Face swelling or trouble breathing"));

    private static final Template WELLNESS = new Template(
            "ROUTINE", "General Practice",
            "This sounds like a wellness question that a routine visit can answer. Keep an eye on {pet} in the meantime.",
            List.of("A normal wellness or preventive-care need"),
            List.of("Book a routine checkup or ask your vet at the next visit.",
                    "Keep {pet}'s vaccination and deworming schedule up to date.",
                    "Note any changes in eating, drinking or energy."),
            List.of("Sudden loss of appetite or energy", "Vomiting, diarrhea or trouble breathing"));

    private static final Template DEFAULT = new Template(
            "ROUTINE", "General Practice",
            "Nothing in your description points to an emergency, but only a veterinarian can say for sure. A routine checkup is a good next step.",
            List.of("A mild, short-lived problem", "A condition that needs an in-person exam to identify"),
            List.of("Book a routine checkup.",
                    "Monitor {pet} and write down any changes.",
                    "Keep fresh water available."),
            List.of("Trouble breathing or collapse", "Repeated vomiting or blood", "Refusing food and water"));

    // ---------------------------------------------------------------- rules (order = priority)

    private static final Predicate<Ctx> APPETITE_LOSS = any(
            "not eating|stopped eating|hasn'?t eaten|has not eaten|won'?t eat|refus\\w* (to )?(eat|food)|loss of appetite|no appetite|off (his|her|its) food|not drinking|hasn'?t drunk");

    private static final Predicate<Ctx> LOW_ENERGY = any(
            "lethar\\w*|tired|low energy|\\bweak\\b|weakness|listless|sluggish|not (himself|herself|playing|moving)|won'?t (get up|move)|lying around|sleeping (a lot|more)");

    private static final Predicate<Ctx> SEVERE_LETHARGY = any(
            "(very|severely|extremely) (lethargic|weak)|can'?t stand|cannot stand|unable to stand|won'?t get up|barely moving");

    private static final List<Rule> RULES = List.of(
            // EMERGENCY
            new Rule(any("difficulty breathing|trouble breathing|struggling to breathe|struggling to breath|can'?t breathe|cannot breathe|hard to breathe|gasping|short of breath|labou?red breathing|blue (gums|tongue|lips)|not breathing|stopped breathing|breathing (very )?(hard|heavily)"), RESPIRATORY),
            new Rule(any("seiz(ure|ing)|convuls|collaps|unconscious|unresponsive|passed out|fainted|(won'?t|can'?t|cannot) wake"), NEURO),
            new Rule(any("poison|toxic|xylitol|chocolate(?! lab)|\\bgrapes?\\b|raisins?|rodenticide|antifreeze|ethylene glycol|\\blil(y|ies)\\b|ibuprofen|paracetamol|acetaminophen"), TOXIN),
            new Rule(any("(heavy|severe|profuse|uncontrolled|excessive)(ly)? bleed\\w*|bleeding (heavily|a lot|badly|profusely)|(won'?t|will not|doesn'?t|does not) stop bleeding|bleeding (that |and )?(won'?t|will not|doesn'?t|does not) stop|lots? of blood|blood everywhere|pool of blood"), BLEEDING),
            new Rule(any("bloat\\w*|distended (abdomen|belly|stomach)|swollen (abdomen|belly|stomach)|dry[- ]?heav\\w*")
                    .or(any("retching").and(any("nothing|without|unproductive|no vomit|can'?t vomit|cannot vomit|not vomiting"))), BLOAT),
            new Rule(any("(unable|not able|can'?t|cannot|won'?t|trying) to (urinate|pee|wee)|straining to (urinate|pee|wee)|no urine|not (urinating|peeing)|hasn'?t (urinated|peed)|urinary blockage|blocked bladder"), URINARY),
            new Rule(any("hit by (a |an )?(car|vehicle|truck|motorbike|motorcycle|tricycle|bike)|run over|struck by|fell from (a |the )?(balcony|roof|window|height|stairs|tree)|fall from (a |the )?(balcony|roof|window|height|stairs|tree)|dog fight|attacked|snake ?bite|bitten by (a )?snake|broken (leg|back|spine|jaw|bone)|exposed bone|severe trauma|head trauma|heat ?stroke"), TRAUMA),

            // URGENT
            new Rule(any("vomit|diarrh|throwing up|loose stool|runny stool")
                    .and(any("blood|bloody|black stool|tarry|persistent|keeps (vomiting|throwing)|repeated|several times|multiple times|since yesterday|days|more than a day|24 hours|all day|all night|overnight").or(durationOfDays())), GI),
            new Rule(APPETITE_LOSS.and(LOW_ENERGY)
                    .or(SEVERE_LETHARGY)
                    .or(APPETITE_LOSS.or(LOW_ENERGY).and(durationOfDays())), APPETITE),
            new Rule(any("fever|high temperature|hot to (the )?touch|burning up|shivering"), FEVER),
            new Rule(any("limp\\w*|lame(ness)?|won'?t (put|bear) weight|favou?ring (a |his |her |its )?(leg|paw)|can'?t walk|cannot walk|dragging (a |his |her |its )?(leg|paw)|swollen (leg|paw|joint)"), ORTHO),
            new Rule(any("yelp\\w*|crying (out )?in pain|in pain|painful"), PAIN),
            new Rule(any("squint\\w*|\\beyes?\\b.*(swell|swollen|discharge|red|cloudy|pus|closed|bulg|goop|weep)|(swell|swollen|discharge|redness|cloudy|pus|goop)\\b.*\\beyes?\\b"), EYE),
            new Rule(any("ear infection|head tilt|tilting (his|her|its) head|head is tilted|shaking (his|her|its) head|smelly ears?|ear discharge|scratching (his|her|its) ears?"), EAR),

            // ROUTINE
            new Rule(any("itch\\w*|scratch\\w*|hair loss|losing (hair|fur)|shedding|dandruff|rash|hot ?spot|\\bfleas?\\b|\\bticks?\\b|bald (patch|spot)|dry skin|flaky"), SKIN),
            new Rule(any("vaccin\\w*|check-?up|wellness|deworm\\w*|diet|food change|bad breath|nail trim|grooming|neuter|spay|microchip|weight"), WELLNESS),

            // Anything unexplained that has dragged on
            new Rule(longDuration(), PERSISTENT));

    private TriageRuleClassifier() {}

    public static TriageAssessment classify(String species, String petName, String duration, String symptoms) {
        Ctx ctx = new Ctx(normalize(symptoms), duration == null ? "" : duration.toLowerCase(Locale.ROOT));
        String pet = petLabel(petName, species);
        Template t = RULES.stream()
                .filter(rule -> rule.matches().test(ctx))
                .map(Rule::template)
                .findFirst()
                .orElse(DEFAULT);
        return new TriageAssessment(
                t.urgency(),
                fill(t.summary(), pet),
                t.causes().stream().map(s -> fill(s, pet)).toList(),
                t.actions().stream().map(s -> fill(s, pet)).toList(),
                t.redFlags().stream().map(s -> fill(s, pet)).toList(),
                t.specialty(),
                DISCLAIMER);
    }

    private static String normalize(String text) {
        if (text == null) return "";
        return text.toLowerCase(Locale.ROOT)
                .replace('\u2019', '\'')
                .replace('\u2018', '\'')
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static String petLabel(String petName, String species) {
        if (petName != null && !petName.isBlank()) return petName.trim();
        if (species != null && !species.isBlank()) return "your " + species.trim().toLowerCase(Locale.ROOT);
        return "your pet";
    }

    private static String fill(String template, String pet) {
        String capitalised = Character.toUpperCase(pet.charAt(0)) + pet.substring(1);
        return template.replace("{Pet}", capitalised).replace("{pet}", pet);
    }
}
