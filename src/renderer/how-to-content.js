"use strict";
(function (root) {
  const categories = [
    { id: "setup", label: "Set up & connect" },
    { id: "play", label: "Quest, explore & travel" },
    { id: "ai", label: "Use Companion & AI" },
    { id: "characters", label: "Characters & gear" },
    { id: "craft", label: "Professions & Ledger" },
    { id: "groups", label: "Dungeons & groups" },
    { id: "support", label: "Settings & support" },
  ];
  const topics = [];
  function topic(category, id, route, title, keywords, steps, note) {
    topics.push({ category, id, route, title, keywords, steps, note });
  }
  topic("setup", "connect-game", "game", "Connect WoW Forever", "install setup first run find my game folder _forever_ open forever",
    ["Open Settings → Game connection and choose Set up my companion.",
     "Let BF look for the game. If it asks, select the Forever client folder (_forever_) or its parent.",
     "Let BF prepare the addon. Open Forever through BF if offered, or start it as you normally do."]);
  topic("setup", "first-character", "game", "Import your first character", "reload snapshot first save initial import missing character login cannot see my character can't see my character don't see my character",
    ["At WoW’s character screen, make sure BackstageForever is enabled in AddOns and enter the world.",
     "Log out normally to save, or type /reload in WoW to save and keep playing. BF reads the save automatically.",
     "Check the top character picker. Repeat once for each alt you want to see in BF."],
    "BF can import characters the addon has seen and saved. It cannot list every character on your WoW account.");
  topic("setup", "follow-wow", "characters", "Follow WoW or pin an alt", "switch characters right toon wrong character alt auto follow pin",
    ["Leave Follow WoW on to let BF switch to a known character as you play.",
     "Choose a different character in the top picker to pin that view while you play another.",
     "Choose Resume Follow WoW when you want Now, World Map, and Companion to follow your game again."]);
  topic("setup", "command-dock", "game", "Open the Command Dock and review health loss", "dock /bf dock recap death health timeline trainer arrow",
    ["Outside combat, type /bf dock in WoW. Choose Next Step Arrow or Nearest Trainer for directions.",
     "After a death, type /bf recap to review recent drops in health. Each change can include several hits or healing. The timeline resets when you return to life."]);
  topic("setup", "repair-game", "game", "Fix a connection that is stuck waiting", "stuck waiting not working addon disabled addon missing no data fix connection refresh repair can't read",
    ["Open Settings → Game connection → Live Link Doctor and choose Check my setup. Review the folder, character, live link and AI checks. Choose Check again after making changes.",
     "Choose Fix connection in the header for a stale character, or Review setup in the Doctor to check the game folder.",
     "If BF prepared the addon while WoW was open, restart the game so it can find the new files. Check AddOns at the character screen.",
     "Enter the world, then log out or voluntarily reload to give BF the first save. Use the repair action if BF reports missing files."],
    "Files prepared means BF placed the addon files. A character snapshot confirms that the game saved them running.");
  topic("setup", "live-link", "game", "Understand Live and Last saved", "live link white line bar minimized remote desktop hdr /bf live safe stale last saved",
    ["Look beside the active character to see whether BF has live information or a saved snapshot.",
     "If WoW is minimized, bring it back. Enable Read my live position from the game window in BF, then use /bf live on in WoW chat.",
     "If remote desktop or display settings make the live strip unreadable, type /bf live safe in WoW."],
    "Live information depends on the supported client, desktop platform, selected character and fields the game can share.");
  topic("setup", "partner-addons", "game", "Install or update Questie and GatherMate2", "how to install questie questiedb gathermate2 tomtom auctionator addon manager partners",
    ["On Windows, close WoW and open Settings → Game connection → Addons for Forever.",
     "Choose Check for updates, then Install or Update on the addon you want. Questie includes its companion QuestieDB package when supported.",
     "Use Update installed addons to refresh the managed addons you already use. Enable the addon in WoW when you start it again."],
    "Use the publisher links for addons that BF lists without a built-in installer.");
  topic("setup", "accountless", "guide", "Start without an account or AI", "field guide beginner manual solo first launch no login welcome tour",
    ["Open Help → Field guide or replay the welcome tour if you want a quick overview.",
     "Connect your game, create a manual character, or start planning without a character.",
     "Try Now and World Map first. You can configure AI and guild services later if you want them."]);

  topic("play", "personal-companion", "assistant", "Personalize your Companion", "learning quiet guide adventurer veteran sharing privacy evidence patterns",
    ["Open Companion and expand Personal Companion. Choose a tone for this character. Enable occasional tips if you want short notices on Now.",
     "Turn on Learn locally and play with Live Link. Choose Playing solo this session when appropriate. After ten sampled minutes a new expedition can start with a suggested length. Change it whenever you like.",
     "Return here for estimates. Switch learning off to pause it or choose Forget patterns to clear them and stop learning. Character sharing is separate.",
     "To include character context, select Use my active character below your question. This applies to desktop and in-game questions across characters. Re-enable it after upgrading to 2.4."],
    "Historical map points are clues. Check today's location in game. AI suggestions can be wrong."),
  topic("play", "before-leaving", "now", "Before you go", "show my find personal herb mining saved bags equipment upgrades turn-in rewards crafting training",
    ["Look below Do this next on Now. BF shows a suggestion only when there is evidence for this character. Expand the row at the bottom for additional ideas.",
     "Use Show my find to open a spot where this character gathered near the planned stop. It marks a previous visit. Check in game for a fresh spawn.",
     "Choose Compare gear or See rewards to review the saved equipment comparison. Item advice needs matching game data. Check the item before equipping it or accepting a reward.",
     "Open Professions to review a recipe and its materials. If you have collected more, update your save with /reload or by logging out."],
    "During a fight BF keeps this section quiet. It never buys, crafts or equips items for you."),
  topic("play", "adventure-trip", "now", "Preview a trip and return after a detour", "this trip follow-up trainer supplies flight return point gathering",
    ["Open Now with your live character and expand This trip under a quest. Check possible follow-ups in WoW. Nearby stops appear only with a reliable point on the same map.",
     "Use Show on map to inspect a stop. Availability, stock and paths can change. A pinned quest or five minutes or less on your expedition keeps optional errands quiet.",
     "Visit the quest point, then explore. For up to 30 minutes, look for the return marker in This trip if you move away with the same task active. The marker clears when you switch characters or lose the link."],
    "No preview? Wait for a complete live quest log outside combat and instances. Turn off Discovery if you want quest details."),
  topic("play", "living-now", "now", "Use the Living Companion", "before you leave return hand in quiet combat stuck hints resume shortcuts",
    ["Choose Now. Check the activity above your next step. Use Quest log, Where to level or Class training to jump to the relevant part of the page.",
     "Keep the live link on. After combat or rest, use Resume on map if the same quest is still active and has a location.",
     "After a Herbalism or Mining milestone, check Nearby on World Map for relevant recorded spots. Visibility depends on your map layers and gathering skill. A spot may be empty.",
     "Before you leave appears when you move away from a nearby ready hand-in. The orange map accent marks a departure reminder. Teal marks the current stop when a corresponding pin is visible.",
     "After five minutes moving around the same area without a new tracked milestone, Review objective opens the quest. Partial item pickups may be invisible to BF.",
     "If you see Last saved, check Settings → Game connection → Live Link Doctor. Discovery mode hides the extra hints."],
    "These reminders use local session data. No AI subscription, automatic travel or background AI requests are needed.");
  topic("play", "now", "now", "Decide what to do next", "now live overview where to level next stop moment xp",
    ["Open Now and check the character and freshness in the header.",
     "Read Do this next. Use Show on map for a located step or Open quest for its details.",
     "Open On the horizon for later options, or Recent moments to choose which live moments pop up."]);
  topic("play", "living-guide", "now", "Read the Living Guide", "what if comparison plans clear log party retrace ghost trail session compass directions /bf here",
    ["Open Now with your live character selected. When a suggestion is available, expand Living Guide for the reason and the next step.",
     "Choose Check the sources for build and sighting details. A past gathering spot can be empty. If reports disagree, check the quest text in WoW.",
     "Look for walking directions when your marked quest is in another zone. In WoW, type /bf here or bind the Living Guide key for a private reminder. Repeat within 15 seconds for more detail on that quest.",
     "Open What if I change plans? to compare opportunities. Open This session for challenges, recent progress and a copy preview. Copy recap includes counts only. Paste it yourself if you want to share it.",
     "For a trail, enable personal trail recording on World Map and move around. Retrace my steps appears for a recent trail in your current area."],
    "This session resets on a character change or a long signal gap. Combat, an incomplete live quest log, and Quiet mode can hide the ribbon. Saved supply counts can change.");
  topic("play", "campfire-journal", "now", "Read your quest chapters", "illustrated story stages branching campfire journal learning",
    ["Open Journey and choose the story view. Look for Quest chapters after saving a hand-in with /reload or logout.",
     "Read related quests below each entry. Progress unknown means the saved character cannot confirm it.",
     "For a Campfire journal, enable local learning in Personal Companion. Journey can keep dates and counts from up to 12 sessions. Forget patterns clears them."],
    "Chapters need a compatible quest reference. Only saved hand-ins appear.");
  topic("play", "volunteer-bounty", "world-map", "Ask for a quest volunteer", "bounty activity elite craft gather help expiry level band",
    ["Select a World Map quest. Open Ask in WoW Chat, then Community quest meetups.",
     "Choose Post a quest bounty or Offer to help. Pick an activity and a time limit. Check your public name, realm, faction, quest, zone and level range before consenting.",
     "Watch your zone for a match. Copy a whisper and send it in WoW yourself. Remove your post early or let it expire."],
    "Posts are public volunteer requests. Use Block or Report on an unwanted listing.");
  topic("ai", "guide-questions", "assistant", "Ask about your current session", "what if recap my session who are we waiting for materials walking plans",
    ["With Use my active character on and Live Link connected, ask “Recap my session” or “Compare my options”.",
     "Try “Can I trust this marker?”, “What materials should I keep?”, “Who are we waiting for?” or “How do I walk to my next stop?”.",
     "Look for the local answer. If your session changes, ask again for the newest information."],
    "These specific questions use the local guide. Their answers are kept out of later model requests.");
  topic("play", "simple-sidebar", "now", "Simplify the sidebar", "five sections navigation world character community shortcuts",
    ["Choose Simplify sidebar above Settings. Select World to see Quests, Explore, Travel, Dungeons and Professions.",
     "Choose Character for your journal, alts and bags. Community opens plans, party, guild and calendar.",
     "Choose Show all sections to restore the full sidebar. Search everything works in either layout."]);
  topic("craft", "material-hint", "preparation", "Know which materials to keep", "tooltip shopping list crafting recipe bags",
    ["Choose a specific recipe and craft count in the in-game profession plan. Keep shopping help enabled.",
     "Outside combat, hover over a required material in your bags. BF shows how many to reserve and, where the game reports it, how many you still need."],
    "No item is bought, sold, moved or reserved automatically.");
  topic("play", "mini-now", "now", "Keep a small guide beside WoW", "mini now overlay always on top small window field watch",
    ["Open Now and choose Mini Now beside the character banner.",
     "Move the small window somewhere you can read it while playing. Use the full Now page to change your plan.",
     "Return to BF when you want to review map details or answer a connection prompt."]);
  topic("play", "search-world", "quest-guide", "Search quests, NPCs, items, and commands from any screen", "search everything ctrl k world finder spell boss look up",
    ["Choose Search everything on the left rail or press Ctrl+K.",
     "Type the name of a quest, NPC, item, spell, zone, boss, or command.",
     "Use the arrow keys and Enter to open a result. Press Escape to return to your screen."]);
  topic("play", "expedition", "now", "Start or wrap up an expedition", "live expedition session length detour plan route wrap up keep my plan",
    ["On Now, open Plan a timed expedition if the automatic plan is showing. Pick a session length and choose Start expedition.",
     "Follow the same next stop on Now, World Map, or Companion. BF advances when it observes supported progress.",
     "Choose Wrap up in 5 minutes for a shorter finish. Choose Resume full expedition to return to the longer route before its original deadline.",
     "Choose Copy route outline on a timed expedition. For another run, open Use a route outline, paste it, and choose Review outline. BF checks which stops it can guide for the selected character before you start."]);
  topic("play", "automatic-now", "now", "Let Now plan as you play", "automatic route do this next live pause resume pin follow wow",
    ["Log in on a character connected to BF through Live Link. When BF has the live quest log and location, Now picks a next step and shares it with World Map and Companion.",
     "Use the quest’s pin action to keep that goal first. Choose Pause automatic planning to hold the route, or Resume automatic planning to follow live changes again.",
     "When the live link is unavailable, BF uses Last saved guidance and shows the most useful recovery step it can identify. Once it reconnects, BF checks for confirmed progress before advancing.",
     "Look for Since you last played after returning to a character, or ask Companion ‘What changed while I was away?’ Dismiss the recap when you’ve read it. The next action is already updated."]);
  topic("play", "automatic-extra-stops", "now", "Fit another useful stop into your trip", "trip counts twice trainer supply vendor quest short session hand in dungeon prep",
    ["When Now or World Map offers a useful stop near your main destination, choose Preview stops on map. Your original plan stays in place.",
     "Use Not now on Now to skip that extra suggestion. Check any listed vendor stock or trainer skills in WoW.",
     "Open Only have a few minutes? for a verified nearby hand-in when available. Walking time can be unknown.",
     "If an upcoming dungeon belongs to this character, Now can show a preparation check. Open it to review the dated evidence and the rest of your checklist.",
     "If your guild sign-up was recently confirmed and the event starts soon, open Guild from its reminder to check the meeting point."]);
  topic("play", "live-opportunity", "now", "Catch a nearby hand-in while you play", "live opportunity catch nearby ready quest turn-in hand-in map companion keep route get unstuck",
    ["Play with Live Link connected. When BF confirms a newly actionable hand-in nearby, the same opportunity appears on Now, World Map, and Companion.",
     "Choose Show on map to see the receiver, or dismiss the opportunity and keep your current route.",
     "If you’re blocked, ask Companion “Get me unstuck.” It checks your current step and looks for a verified hand-in nearby when character sharing is enabled."]);
  topic("play", "adventure", "adventure", "Choose a goal and plan a session", "adventure director discovery mode hints what if goal pin",
    ["Open Adventure → Journal and choose what you want to work on.",
     "Review the suggested steps and pin a quest, profession, or reputation goal when offered.",
     "Use Discovery Mode if you prefer to reveal details yourself."]);
  topic("play", "living-world", "world-map", "Use Living World and compare gathering trails", "highlight ghost routes memory retention map leveling attunement reputation",
    ["Open World Map on your imported character. Leave Highlight on Automatic, or choose an activity. Select the suggested destination to inspect it. Zoom in for more labels.",
     "Only visible pins qualify. Check Map layers if a category is empty. For crafting, choose a recipe in Living resource atlas. Dungeon access uses confirmed saved access quests. A gold highlight never confirms availability.",
     "Expand Compare gathering routes. Suggested links nearby visible spots that meet your saved skill. Lines show direction only. Check the terrain in WoW.",
     "For personal comparisons, open Living Atlas and turn on Keep my trail. Keep World Map open with Live Link connected. Visit a zone, gather, then use /reload or log out to save finds. Compare Latest visit and Most finds. Counts match nearby saved finds to visit times and can miss unrecorded loot.",
     "Set Visits per zone to trim older visits, or clear trails for this character. Turn off recording to stop adding points. Saved landmarks are separate."],
    "Trail memory stays on this computer. Up to 300 points per zone are retained across 16 zones. Disconnects and long gaps separate visits. A comparison needs at least two points in one visit."),
  topic("play", "map", "world-map", "Find and follow a point on World Map", "map pin waypoint focus on my plan directions coordinates filter living atlas",
    ["Open World Map and select a zone or follow your character’s position.",
     "Search for a place or select a marker. Read its source and use the waypoint action when one is available.",
     "Choose Focus on my plan to reduce unrelated markers. Expand Living Atlas for private landmarks and recorded trail."]);
  topic("play", "solo-help", "world-map", "Ask for company on a quest", "solo help meetups draft chat whisper elite outdoor quest find a player block report",
    ["Select a supported quest or landmark on World Map, then choose Ask in WoW chat. Edit and copy the message before sending it yourself.",
     "To preview a meetup, paste the reply into BF and review the recognized place before opening it on the map.",
     "For a supported outdoor quest, open Community quest meetups to browse. Pick Quest together, I can mentor or I want a mentor. Review the details before you post. Watch this zone checks once a minute for 20 minutes and shows matching live quests on Now, Party and World Map. Leaving the zone ends the watch. You can remove your notice, hide or block another listing, or report a problem."]);
  topic("play", "quest", "quest-guide", "Find a quest, its objective, and its receiver", "quest guide npc quest giver turn in hand-in missing pin rewards quest chain",
    ["Open Quests and search by title. Check whether the quest is active, ready, or a reference entry.",
     "Open the quest and read its objectives, rewards and chain details where available.",
     "Use the map action if BF has a location. Check whether it is a game point, a reviewed reference, or an approximate area."]);
  topic("play", "zones", "zones", "Find a zone for your level", "zones where to level level range faction leveling zone",
    ["Open Adventure → Zones or the Where to level list on Now.",
     "Compare the area’s level range and quest coverage with your current level.",
     "Open the zone on World Map and check local quests before you travel."]);
  topic("play", "travel", "travel", "Compare walking, flights, and transport", "flight path walking boat zeppelin hearth thunder bluff stonetalon routes travel directions",
    ["Open Adventure → Travel and pick your origin and destination.",
     "Review supported routes for your faction. Check flight-path discovery, transfer steps, and whether a time is measured or estimated.",
     "Open the route or ask Companion for an available walking itinerary."],
    "A missing route means BF lacks verified coverage for that connection. Check the in-game flight master or map when needed.");
  topic("play", "route", "guided-route", "Follow and edit a guided route", "route editor next stop skip ordered path waypoints",
    ["Open Adventure → Guided route and choose or review a route for your selected character.",
     "Read the current step and open its map point if available.",
     "Use the route controls to skip a step, resume one, or change the route when your priorities change."]);
  topic("play", "commands", "commands", "Use the in-game Compass and slash commands", "move hide show adventure box popup arrow macro /bf hide /bf show /bf next /bf help sell junk",
    ["In WoW chat, type /bf help to see command groups, or open Help → Commands in BF to search examples.",
     "Drag the Compass by its title. Collapse or close it with its controls, or use /bf hide and /bf show.",
     "Type /bf next for a supported quest arrow. Use BF Layers on the WoW map to choose which map information to show."]);
  topic("play", "coverage", "coverage", "Check what BF knows about a zone", "data coverage missing npc outdated forever source build no location",
    ["Open Help → Data coverage and choose the zone you are interested in.",
     "Check the compatible build and look at the covered quest and location details.",
     "Use Help → Report a problem to share a missing or incorrect entry you can describe."]);

  topic("ai", "ask", "assistant", "Ask Companion about your character", "ai ask chat current npc quest prompt character context send enter offline",
    ["Open Companion and ask a specific question about your quest, destination or goal.",
     "Leave Use my active character checked if you want BF to use that character’s details. Review the current context and freshness label.",
     "Press Enter to send or Shift+Enter for a new line. Check the sources and any map action in the response."],
    "Local references can answer supported travel, quest and NPC questions without an AI provider.");
  topic("ai", "providers", "connections", "Connect an AI provider and choose a model", "ai openai chatgpt anthropic claude grok xai ollama cloud api key oauth model picker subscription",
    ["Open Settings → AI connection and choose a provider. For local Ollama, start Ollama and install a model using Ollama before selecting it in BF.",
     "For a cloud API, save its key in the provider’s API mode. If BF offers subscription sign-in for that provider, choose it and finish the official sign-in.",
     "Choose an available model. Use Refresh models if the list is empty, then try a short WoW question in Companion."],
    "Chat subscriptions and API access are separate. Check the mode, model access and charges for your own account. Grok uses xAI API mode in this build.");
  topic("ai", "ai-retry", "connections", "Fix an empty model list or failed answer", "refresh models no model api error bad credentials billing claude code connect",
    ["Confirm the selected provider and sign-in mode under Settings → AI connection.",
     "Check that Ollama is running locally, or that your cloud account has access to the model. Claude subscription sign-in requires the supported official Claude Code executable.",
     "Use Refresh models, then pick a listed model and check the save status before trying Companion again."]);
  topic("ai", "in-game-ask", "game", "Set up the in-game Companion handoff", "ask in game companion bridge windows game questions",
    ["Open Settings → Game connection and review the Ask in game controls.",
     "Connect the live link, review whether the active character can accompany questions, and turn on the feature if you want it.",
     "Press Alt+Shift+A on Windows or use /bf ask. Context and Use my active character share one preference. BF withholds character details when it cannot confirm a match."]);
  topic("ai", "voice", "assistant", "Dictate a question or hear directions", "voice speech read aloud hands free field guide microphone windows",
    ["Open Companion and expand Voice. Select an available local voice or recognizer if the app offers one.",
     "Hold the field-guide control while speaking a supported question, then release it.",
     "Review the answer and open its waypoint if offered. On Now, use Speak steps to hear the current plan."],
    "Voice uses supported Windows speech features. Check availability in the Voice panel.");
  topic("ai", "memory", "assistant", "Review what Companion remembers", "memory conversation session clear private share profile report answer",
    ["In Companion, expand its memory controls to review saved entries.",
     "Choose what to include before asking, and review or remove entries you no longer want.",
     "Use Clear conversation when starting over. Use Review and report last answer to inspect a report before sending it."]);

  topic("characters", "journal", "characters", "Keep a character journal and set goals", "journal character notes manual profile race faction goals",
    ["Choose a character in the header and open Characters → Journal.",
     "Review the imported details or create a manual character if you are planning without a game save.",
     "Add your notes and goals, then switch characters to keep each journal separate."]);
  topic("characters", "alts", "alts", "Compare alts and plan Legacy challenges", "all characters alt roster legacy points challenges compare",
    ["Open Characters → All characters to review the characters BF has recorded.",
     "Use the Legacy roster planner from Characters to compare candidates and assign challenges.",
     "Confirm completed unlocks against the in-game Legacy panel before recording progress or spending points."]);
  topic("characters", "gear", "sheet", "Compare gear and plan upgrades", "character sheet item level stats gear plan sets /bf set save /bf set wear",
    ["Open Characters → Sheet to inspect equipped gear, empty slots and captured stats. Expand a saved set to see base score changes by slot. Keep both hands in mind when swapping weapons.",
     "Open Gear plan and set the stats you care about. Check where each suggested item comes from.",
     "In WoW, /bf set save dungeon records the outfit you are wearing. Use the Commands guide for equipping and other set commands."]);
  topic("characters", "talents", "talents", "Plan talents and training", "talent tree class academy trainer cost spend talent build",
    ["Open Characters → Talents and choose your character’s class or available guide.",
     "Compare the saved setup with the plan before spending a point.",
     "Review suggested training and costs when available, then make your choices in WoW."]);
  topic("characters", "journey", "journey", "Replay your recorded adventure", "journey replay landmarks chapters track timeline discoveries",
    ["Open Characters → Journey and choose Adventure replay.",
     "Step through the recorded chapters. Select a visit to open its saved point on World Map.",
     "Use Living Atlas on World Map to review or clear recording history for that character."]);
  topic("characters", "badges", "badges", "Find badges and see progress", "badge case achievements medals unlock",
    ["Open Characters → Badges or select Open Badge Case on Now.",
     "Choose a badge to see how it is earned and what BF has recorded.",
     "Check the selected character and the latest save if recent progress is missing."]);

  topic("craft", "professions", "preparation", "Plan a recipe and find ingredients", "profession coach workshop recipe book reagents herb mining gather craft materials trainer",
    ["Open Adventure → Professions and choose the profession and recipe you want.",
     "Set the number of crafts and compare what you carry with the missing reagents. Follow Crafting order from top to bottom. Compare my characters shows local stock and recipes from the past seven days for this visit. Other characters’ supplies never reduce your shopping list. Expand Ask for materials to review and copy a chat message about missing items. Track bag increases for 30 minutes and save with /reload after a trade. All sources count.",
     "Open a material’s available source or add the checklist to a plan. Check World Map for dated gathering records."],
    "A historical gathering mark shows where a material was observed. Check the area yourself for current availability.");
  topic("craft", "find-item", "ledger", "Find an item across your characters", "where is my item bags bank mail inventory alt storage search",
    ["Open each character’s bank or mailbox in WoW once with the addon enabled and let the game save.",
     "Open Ledger → Bags & bank, then search the item name and check which character and location have it.",
     "Read the observation date before switching characters or visiting the bank."]);
  topic("craft", "gold", "ledger-gold", "Track gold, prices, and mount savings", "gold economy auction house price riding mount saving /bf prices",
    ["Open Ledger → Gold & prices to review balances and set a savings goal.",
     "If you want price history, use the price-recording option in WoW and browse the Auction House yourself.",
     "Check the recorded date before using a price to budget or buy an item."]);
  topic("craft", "profit", "ledger-crafts", "Estimate craft profit", "craft profit auction reagent market price workshop",
    ["Open Ledger → Craft profit, choose a character, and find the recipe in the table.",
     "Review the reagent costs and price observations BF has for the product.",
     "Use the estimate to compare crafts. Confirm current prices before spending gold."]);
  topic("craft", "reputation", "ledger-reputation", "Track reputation toward a target", "reputation standing rep faction exalted",
    ["Open Ledger → Reputation to review standings captured on the selected character.",
     "Choose a faction and record or pin your next standing goal if available.",
     "Check the dates on observations when comparing progress across characters."]);
  topic("craft", "material-map", "world-map", "Find gathering observations near you", "living resource atlas nodes herbs ore mining herbalism gathermate2",
    ["Open World Map and expand Living resource atlas.",
     "Choose a gathered material or inspect the sources for a saved recipe. Check the dates and source labels on the map.",
     "With GatherMate2 installed, use /bf nodes partner in WoW to see a few nearby historical notes for a gathering profession you know."]);
  topic("craft", "cooldowns", "ledger-cooldowns", "Check profession cooldowns", "cooldowns transmute ready next reset tradeskill",
    ["Open Ledger → Cooldowns and check which character owns each cooldown.",
     "Look for its recorded ready time before logging onto that character.",
     "Use Plans → Calendar when you want to see cooldowns alongside other dates."]);

  topic("groups", "plans", "company", "Save a plan or checklist", "my plans campaign trip session calendar supplies plan pack",
    ["Open Plans → My plans and choose the checklist or activity you want to prepare.",
     "For a dungeon plan, choose the character, dungeon, role and date. Look for matching preparation in Now and Companion.",
     "Check items off as you go. Review any plan pack you import before accepting it."]);
  topic("groups", "calendar", "calendar", "See upcoming events and reminders", "calendar dates mail expires resets reminders cooldowns",
    ["Open Plans → Calendar and choose the date you want to review.",
     "Check each event’s time and character. The calendar also shows available mail expiry and cooldown observations.",
     "Open the related plan or use the Guild page to review an event and sign up."]);
  topic("groups", "party", "party", "Plan and quest with a party", "tank healer dps party board lfg party guide group shared quest",
    ["Open Plans → Party to set a plan, roles or a realm-board listing.",
     "Open Find a partner to draft an invitation. Choose an activity or available live quest and a time. Paste it in game yourself. After agreeing, use Start team-up for a private timed checklist on Party, Now and World Map. It ends when you switch characters or close BF.",
     "Choose your role and turn on the realm party board to see a group that needs your role within five player levels. Review Copy introduction and paste it in WoW yourself.",
     "In WoW, use /bf party guide on to see up to three shared quests. Look under On the horizon on Now or World Map. Use /bf party guide off to stop suggestions.",
     "For a shared expedition each player types /bf party route on while grouped. The leader shares up to three quest IDs. Start an expedition on Now. Only matching live stops can lead. Personal pins win. Use /bf party route off to stop following.",
     "Finish your team-up or let the timer run out for a private recap. Progress counts your observed quest changes. Switching characters clears it.",
     "Use Show shared quest on map from the outlook when BF verifies a point for your current stage."]);
  topic("groups", "guild", "guild", "Link a guild, sign up, or view a rally", "guild link discord bot invite code /bf guild link permissions sign up rally officer",
    ["Open Plans → Guild and follow the guild-link setup or your guild’s invite instructions.",
     "Use Guild & Party guide for the current in-game steps and the roles that can create, rotate or share a link.",
     "Open an event to sign up, review readiness, or view an officer’s rally point. Choose Follow this meeting point to add it to your plan. If it moves, review it in Guild before following the latest point.",
     "If the event lists supplies, you can claim the task, share completion, or release it. Claiming shares your character name and task status with linked guild members.",
     "If Discord is available, follow the connection controls in Guild."],
    "Discord access depends on the service and your server permissions. Guild plans and sign-ups can be used separately.");
  topic("groups", "guild-guide", "guild-guide", "Troubleshoot Guild and Party setup", "guild waiting discord connection unavailable test post bot help connect",
    ["Open the Guild & Party guide from the Field guide or the Guild page.",
     "Match the steps to your role. Check the selected WoW character, the guild membership and the connection status.",
     "If Discord is unavailable, check the Guild page for service status. Use Help → Report a problem if the link is still stuck."]);
  topic("groups", "dungeons", "dungeons", "Prepare for a dungeon or raid", "dungeon raid atlas boss tips loot fieldbook enter level",
    ["Open Adventure → Dungeons & raids, then pick the instance.",
     "Review its published or observed level information, quests, loot and encounter notes.",
     "Choose a role or practice a reviewed encounter where available. Check keys and attunements before leaving."]);
  topic("groups", "runs", "run-history", "Review dungeon run history", "run history recorded encounters dungeon clears saved runs recap",
    ["From Adventure → Dungeons & raids, open Run history.",
     "Choose the recorded run you want and check its character, date and observations.",
     "If a run is missing, check the selected character and whether the addon captured and saved it."]);
  topic("groups", "keys", "attunements", "Check keys and attunements", "keys attunements access locked keyring prerequisites",
    ["Open Keys & attunements from Adventure → Dungeons & raids.",
     "Choose the instance and review the requirements and any captured character evidence.",
     "Use the game to confirm access if BF shows an unknown requirement or a saved result."]);
  topic("groups", "practice", "practice-lab", "Rehearse an encounter offline", "practice lab rehearsal tank heal dps training boss simulation",
    ["Open Adventure → Practice Lab or enter from a supported dungeon briefing.",
     "Choose the lesson, role, or scenario available for that encounter.",
     "Step through the choices and review feedback. You can repeat the drill before joining a real group."]);

  topic("support", "updates", "updates", "Install a BF update and read what changed", "check for updates restart installer progress update could not verified whats new release",
    ["Open Settings → Updates and choose Check for updates. Read the release highlights when an update is offered.",
     "On Windows, wait for Ready, then choose Restart and update. Watch the installer window for progress.",
     "If the update cannot download, retry or use Open Releases for the correct platform installer."],
    "Update options depend on your desktop platform. Keep the app open while it downloads a Windows update.");
  topic("support", "sharing", "privacy", "Review privacy and community sharing", "privacy stop sharing disable telemetry analytics map upload contributor community diagnostics",
    ["Open Settings → Privacy & sharing and review each switch for community sharing, install reporting and error reports.",
     "Change the switches you want and read the descriptions of what they control.",
     "Use the community controls in Game connection to review or forget contributions when available."]);
  topic("support", "backup", "guide", "Back up or recover your journal", "backup export import restore reset data recovery transfer another pc",
    ["Open Help → Field guide and find Backups, updates and starting over.",
     "Choose Export backup and keep the file somewhere you can find it. On another installation use Import backup and review what it replaces.",
     "Enter provider credentials separately and reconnect the game on that computer. If BF offers startup recovery, review the recovery point before restoring."]);
  topic("support", "helper-settings", "game", "Choose in-game helpers and reuse settings", "settings profiles desktop view presets layout addon helper warnings junk battlefield /bf profile",
    ["Open Settings → Game connection and find the in-game helper or desktop view controls.",
     "Review the available preferences for the selected character, such as map and Compass options, notices, or button sizes.",
     "For addon settings you want to keep or transfer, open the in-game settings profile panel with /bf profile and follow its export or import steps."]);
  topic("support", "report", "report", "Report a problem with useful details", "support bug diagnostics send report screenshot missing quest",
    ["Open Help → Report a problem and describe what you were doing and what happened.",
     "Include the screen, version, and visible status or error. Preview any diagnostics included with your report.",
     "Review the contents and send when ready. Open My reports later to check for a reply."]);
  topic("support", "reports", "reports", "Find a reply to your support report", "my reports inbox reply response support",
    ["Open Help → My reports to find reports sent from this installation.",
     "Select the relevant report and review its status or reply.",
     "Keep any report reference handy if you need to follow up from another installation."]);
  topic("support", "using-help", "how-to", "Find answers in How-To", "how-to help F1 offline manual topic search instructions",
    ["Open Help → How-To from the top menu, press F1, or use the Help tabs inside BF.",
     "Search for a feature, a command, or the words you see on screen. Pick a topic and read its steps.",
     "Use the screen button below the steps to go straight to the tool."]);

  const stop = new Set(["a", "an", "can", "could", "do", "how", "i", "is", "me", "my", "please", "should", "the", "to", "where", "would", "you"]);
  const normalize = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();
  const index = topics.map(entry => ({
    entry,
    fields: [entry.title, entry.keywords, [...entry.steps, entry.note || ""].join(" ")].map(value => {
      const text = normalize(value);
      return { text: ` ${text} `, tokens: text.split(" ") };
    }),
  }));
  function findTopics(value = "", category = "") {
    const phrase = normalize(value);
    const tokens = phrase.split(" ").filter(word => word && !stop.has(word));
    return index.filter(({ entry }) => !category || entry.category === category).map(({ entry, fields }) => {
      if (!tokens.length) return { entry, score: 1 };
      const weights = tokens.map(token => Math.max(...fields.map(({ tokens: terms }, field) => {
        const weight = [8, 5, 2][field];
        if (terms.includes(token)) return weight;
        return token.length >= 3 && terms.some(term => term.startsWith(token)) ? Math.floor(weight / 2) : 0;
      })));
      const phraseBonus = fields.slice(0, 2).reduce((bonus, { text }, field) =>
        bonus + (text.includes(` ${phrase} `) ? [12, 8][field] : 0), 0);
      return { entry, score: weights.every(Boolean) ? weights.reduce((sum, weight) => sum + weight, phraseBonus) : 0 };
    }).filter(row => row.score).sort((left, right) => right.score - left.score).map(row => row.entry);
  }
  const content = { categories, topics, findTopics };
  if (typeof module === "object" && module.exports) module.exports = content;
  else root.HowToContent = content;
})(globalThis);
