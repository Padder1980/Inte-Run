# Your message to parkrun — ready to send

**What to do (about 5 minutes):**
1. Go to parkrun's own website and open **Contact us** (the help or support form). If it asks for a topic, pick the one about apps, data or partnerships.
2. Copy the message below into it. Put your own name and email where it says.
3. Send it. That's all — nothing in the app waits on the answer.

When they reply, paste their answer into a new Claude session with "parkrun replied". If it's a yes, that session adds the list from whatever source they give. If it's a no, nothing changes: runners keep typing their parkrun's name.

---

**Subject:** Permission to list UK parkrun event names in a running app

Hello parkrun team,

I'm building Inte-Run, a running-coach app for iPhone and the web. A runner tells it their goal race and it builds a training plan towards that day.

Lots of runners want their goal to be a parkrun, so the app now lets a runner type the name of their parkrun and pick the Saturday they want to run it. Their plan is then built towards that Saturday.

I'd like to let runners pick their parkrun from a list instead of typing it, and I'd like to ask your permission first. We have not taken anything from your website, and we won't: I know your terms don't allow automatic collection.

**What we would use:** only each UK 5k event's name and its town (for example, "Hartlepool parkrun, Hartlepool"). Nothing else — no results, no runner data, no course maps, no times, no logos. The list would sit inside the app, and searching it sends nothing anywhere. It would show the date it was last updated, and we would refresh it from whatever source you prefer.

**How the app writes about parkrun:** "parkrun" is always in lower case, there is no logo, and the app says "Inte-Run is not affiliated with parkrun" beside the choice. I'm happy to change any of that to what you prefer.

My questions:
1. May the app include a list of UK parkrun event names and their towns?
2. If yes, is there a source you would like us to use (a file, a feed, or your developer access), and are there terms we should follow?
3. Is there anything you would like us to change in how the app mentions parkrun?

Thank you for reading this, and thank you for parkrun.

[Your name]
Inte-Run
[Your email]

---

*Why this is needed (for the record):* PLAN.md, Track R, stage R4. parkrun's website blocks automatic collection and gives data access by application, so the app's built-in UK list (`tools/parkrun-directory.json`) ships empty and its builder (`tools/build-parkrun-directory.mjs`) refuses any rows without the date they were taken and where the permission came from. Typing a parkrun's name works without it.
