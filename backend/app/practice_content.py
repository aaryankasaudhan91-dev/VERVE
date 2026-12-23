"""Questions for coding practice, mock drives and the interview coach."""

from __future__ import annotations

from typing import Any

# topic -> [(question, options, answer index, why)]
APTITUDE: dict[str, list[tuple[str, list[str], int, str]]] = {
    "Numbers": [
        ("A price rises from Rs 400 to Rs 500. What is the percentage increase?", ["20%", "25%", "80%", "100%"], 1, "The rise is 100 on a base of 400, which is 25%."),
        ("A can finish a job in 10 days and B in 15 days. How long do they take together?", ["5 days", "6 days", "12.5 days", "25 days"], 1, "1/10 + 1/15 = 1/6 of the job each day."),
        ("A train 200 m long crosses a 300 m platform in 25 seconds. What is its speed?", ["8 m/s", "12 m/s", "20 m/s", "25 m/s"], 2, "It covers 200 + 300 = 500 m in 25 seconds."),
        ("What is the simple interest on Rs 5,000 at 8% a year for 3 years?", ["Rs 400", "Rs 1,200", "Rs 1,298", "Rs 1,500"], 1, "5000 x 8 x 3 / 100 = 1200."),
        ("The ratio of boys to girls is 3:2 in a class of 45. How many girls are there?", ["15", "18", "27", "30"], 1, "Two of five equal parts: 45 x 2/5 = 18."),
        ("Two dice are rolled. What is the chance that the total is 7?", ["1/12", "1/9", "1/6", "7/36"], 2, "6 of the 36 outcomes add up to 7."),
        ("The average of four numbers is 30. Three of them are 25, 35 and 40. What is the fourth?", ["20", "25", "30", "33"], 0, "The total is 120, and 120 - 100 = 20."),
        ("An item bought for Rs 800 is sold for Rs 920. What is the profit percentage?", ["12%", "13%", "15%", "20%"], 2, "The profit is 120 on a cost of 800."),
        ("In how many ways can 4 people sit in a row?", ["4", "16", "24", "256"], 2, "4 x 3 x 2 x 1 = 24."),
    ],
    "Reasoning": [
        ("What comes next: 3, 6, 11, 18, 27, ?", ["36", "38", "40", "42"], 1, "The differences are 3, 5, 7, 9, so the next one is 11."),
        ("If CODE is written as DPEF, how is DATA written?", ["EBUB", "CZSZ", "EBVB", "DBUB"], 0, "Each letter moves one place forward."),
        ("Ravi walks 3 km north, then 4 km east. How far is he from the start in a straight line?", ["1 km", "5 km", "7 km", "12 km"], 1, "A 3-4-5 right triangle."),
        ("All engineers are graduates. Asha is not a graduate. What must be true?", ["Asha is an engineer", "Asha is not an engineer", "All graduates are engineers", "Nothing can be said"], 1, "Every engineer is a graduate, so someone who is not a graduate cannot be an engineer."),
        ("Five people stand in a line. P is before Q, Q is before R, S is last and T is first. Who is third?", ["P", "Q", "R", "S"], 1, "The only order is T, P, Q, R, S."),
        ("Which one does not belong: 16, 25, 36, 48, 64?", ["16", "25", "48", "64"], 2, "All the others are perfect squares."),
        ("What is the angle between the hands of a clock at 3:00?", ["60 degrees", "75 degrees", "90 degrees", "120 degrees"], 2, "Three of twelve parts of 360 degrees."),
        ("Today is Wednesday. What day will it be 100 days from now?", ["Thursday", "Friday", "Saturday", "Monday"], 1, "100 = 14 weeks and 2 days, so two days after Wednesday."),
    ],
    "English": [
        ("Pick the correct sentence.", ["Each of the students have a laptop.", "Each of the students has a laptop.", "Each of the student has a laptop.", "Each of the students having a laptop."], 1, "'Each' takes a singular verb."),
        ("Choose the word closest in meaning to 'concise'.", ["Brief", "Detailed", "Confusing", "Polite"], 0, "Concise means short and clear."),
        ("Choose the opposite of 'scarce'.", ["Rare", "Plentiful", "Costly", "Hidden"], 1, "Scarce means in short supply."),
        ("Fill the gap: She has been working here ___ 2021.", ["for", "from", "since", "by"], 2, "Use 'since' with a starting point in time."),
        ("Fill the gap: If I ___ earlier, I would have caught the train.", ["leave", "left", "had left", "have left"], 2, "An unreal past condition uses 'had' with the past participle."),
        ("Which sentence suits a formal email best?", ["Send me the file asap.", "Could you please share the file by Friday?", "File pls, need it.", "Why have you not sent the file?"], 1, "It is polite and names a clear deadline."),
    ],
    "Computer science": [
        ("Which structure removes the item that was added first?", ["Stack", "Queue", "Binary tree", "Hash map"], 1, "A queue is first in, first out."),
        ("What is the worst-case time of binary search on a sorted list of N items?", ["O(1)", "O(log N)", "O(N)", "O(N log N)"], 1, "Each step halves the range."),
        ("Which of these do threads of the same process share?", ["The stack", "The registers", "The heap memory", "The program counter"], 2, "Each thread has its own stack, registers and program counter."),
        ("What does the I in ACID stand for?", ["Indexing", "Isolation", "Integrity", "Iteration"], 1, "Isolation keeps running transactions from disturbing each other."),
        ("Which HTTP method should be safe to repeat with the same result?", ["POST", "PUT", "Neither PUT nor GET", "Only DELETE"], 1, "PUT is idempotent: repeating it leaves the same state."),
        ("What does DNS do?", ["Encrypts traffic", "Turns domain names into IP addresses", "Assigns MAC addresses", "Compresses web pages"], 1, "It looks up the address behind a name."),
        ("Which condition is needed for a deadlock?", ["Circular wait", "A single process", "Unlimited resources", "Pre-emption"], 0, "The four conditions are mutual exclusion, hold and wait, no pre-emption and circular wait."),
        ("Which normal form removes repeating groups in a column?", ["1NF", "2NF", "3NF", "BCNF"], 0, "First normal form needs a single value in each cell."),
    ],
}

# How many of each go into one mock drive
APTITUDE_MIX = {"Numbers": 5, "Reasoning": 4, "English": 2, "Computer science": 4}

SQL_SETUP = """
CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, branch TEXT, cgpa REAL);
CREATE TABLE drives (id INTEGER PRIMARY KEY, company TEXT, role TEXT);
CREATE TABLE applications (student_id INTEGER, drive_id INTEGER, status TEXT);
"""
SQL_TABLES = "students(id, name, branch, cgpa), drives(id, company, role), applications(student_id, drive_id, status)"
# Two sets of rows, so an answer typed out by hand for one set fails on the other
SQL_DATA = [
    """
    INSERT INTO students VALUES (1,'Asha','CSE',8.9),(2,'Bilal','IT',7.4),(3,'Chitra','CSE',6.8),(4,'Dev','ECE',8.1),(5,'Esha','IT',9.2);
    INSERT INTO drives VALUES (1,'Acme','Backend Developer'),(2,'FinPulse','Data Analyst'),(3,'Orbit','Tester');
    INSERT INTO applications VALUES (1,1,'OFFERED'),(1,2,'APPLIED'),(2,1,'APPLIED'),(4,2,'OFFERED'),(5,1,'SHORTLISTED');
    """,
    """
    INSERT INTO students VALUES (1,'Farah','CSE',7.5),(2,'Gopal','CSE',9.1),(3,'Hina','ECE',8.0),(4,'Irfan','IT',6.2),(5,'Jaya','ECE',7.9),(6,'Kiran','IT',8.4);
    INSERT INTO drives VALUES (1,'Acme','Backend Developer'),(2,'Orbit','Tester'),(3,'Zenith','Support Engineer'),(4,'FinPulse','Data Analyst');
    INSERT INTO applications VALUES (2,1,'APPLIED'),(2,2,'APPLIED'),(2,4,'OFFERED'),(3,1,'OFFERED'),(6,1,'APPLIED'),(6,4,'APPLIED');
    """,
]


def _py(pid: str, title: str, topic: str, difficulty: str, prompt: str, signature: str, tests: list[list[Any]], solution: str, hints: list[str]) -> dict[str, Any]:
    func = signature.split("(")[0]
    return {
        "id": pid, "title": title, "language": "Python", "topic": topic, "difficulty": difficulty, "prompt": prompt, "func": func,
        "starter_code": f"def {signature}:\n    # Write your code here\n    pass\n", "tests": tests, "solution": solution, "hints": hints,
    }


def _sql(pid: str, title: str, topic: str, difficulty: str, prompt: str, solution: str, hints: list[str], ordered: bool = False) -> dict[str, Any]:
    return {
        "id": pid, "title": title, "language": "SQL", "topic": topic, "difficulty": difficulty, "prompt": f"{prompt} Tables: {SQL_TABLES}.",
        "starter_code": "SELECT \nFROM ", "solution": solution, "hints": hints, "ordered": ordered,
    }


# Each Python test is the list of arguments; the expected answer comes from the solution.
# The first two tests are shown to the student as examples, the rest stay hidden.
PROBLEMS: list[dict[str, Any]] = [
    _py("py-window-sum", "Best run of k days", "Arrays and sliding window", "Easy",
        "Return the largest total of any k numbers that sit next to each other in nums. Return 0 if nums has fewer than k numbers or k is 0.",
        "max_window_sum(nums, k)",
        [[[2, 1, 5, 1, 3, 2], 3], [[4, 4], 3], [[-5, -2, -9], 2], [[7], 1], [[], 1], [[1, 2, 3], 0], [[1, 9, -1, -2, 7, 3, -1, 2], 4]],
        "def max_window_sum(nums, k):\n    if k <= 0 or len(nums) < k:\n        return 0\n    total = best = sum(nums[:k])\n    for i in range(k, len(nums)):\n        total += nums[i] - nums[i - k]\n        best = max(best, total)\n    return best\n",
        ["When the window moves one step, which number leaves and which one enters?", "If every number is negative, is 0 a correct starting value for the best total?"]),
    _py("py-longest-budget", "Longest stretch within budget", "Arrays and sliding window", "Medium",
        "nums holds daily costs, all zero or more. Return the length of the longest run of days next to each other whose total is at most budget.",
        "longest_within(nums, budget)",
        [[[3, 1, 2, 1, 1], 5], [[10, 20], 5], [[], 10], [[0, 0, 0], 0], [[1, 1, 1, 1], 4], [[5, 1, 1, 1, 9, 1, 1], 3], [[2, 2, 2], 1]],
        "def longest_within(nums, budget):\n    start = total = best = 0\n    for end, n in enumerate(nums):\n        total += n\n        while total > budget and start <= end:\n            total -= nums[start]\n            start += 1\n        best = max(best, end - start + 1)\n    return best\n",
        ["When the total goes over budget, what should move: the start or the end of the run?", "What does your code return when even one day is over budget?"]),
    _py("py-move-zeros", "Move zeros to the end", "Arrays and sliding window", "Easy",
        "Return a new list with every 0 moved to the end. Keep the other numbers in the same order.",
        "move_zeros(nums)",
        [[[0, 1, 0, 3, 12]], [[1, 2]], [[]], [[0, 0]], [[0, -1, 0, 5]]],
        "def move_zeros(nums):\n    kept = [n for n in nums if n != 0]\n    return kept + [0] * (len(nums) - len(kept))\n",
        ["How can you work out how many zeros are needed at the end?", "What should an empty list give back?"]),
    _py("py-first-unique", "First letter that appears once", "Strings and hash maps", "Easy",
        "Return the index of the first character in s that appears only once. Return -1 if there is none.",
        "first_unique(s)",
        [["placement"], ["aabb"], [""], ["z"], ["aabbc"], ["leetcode"], ["abacbd"]],
        "def first_unique(s):\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for i, ch in enumerate(s):\n        if counts[ch] == 1:\n            return i\n    return -1\n",
        ["Can you know a letter is unique before you have read the whole string?", "Are you returning the letter or its index?"]),
    _py("py-two-sum", "Pair that makes the target", "Strings and hash maps", "Easy",
        "Return the two indexes, smaller first, of the numbers in nums that add up to target. Return an empty list if there is no such pair. There is never more than one pair.",
        "two_sum(nums, target)",
        [[[2, 7, 11, 15], 9], [[1, 2], 10], [[3, 3], 6], [[], 0], [[5], 10], [[-4, 1, 9, 4], 0]],
        "def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n    return []\n",
        ["For each number, what other number would complete the pair?", "Could your code use the same number twice?"]),
    _py("py-brackets", "Balanced brackets", "Strings and hash maps", "Medium",
        "s contains only the characters ()[]{}. Return True if every bracket is closed by the right kind in the right order, otherwise False.",
        "is_balanced(s)",
        [["([]{})"], ["(]"], [""], ["("], [")("], ["{[()()]}"], ["([)]"]],
        "def is_balanced(s):\n    pairs = {')': '(', ']': '[', '}': '{'}\n    stack = []\n    for ch in s:\n        if ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n        else:\n            stack.append(ch)\n    return not stack\n",
        ["When you meet a closing bracket, which opening bracket must it match?", "What is left over at the end when a bracket is never closed?"]),
    _py("py-insert-position", "Where does it belong?", "Searching and sorting", "Easy",
        "nums is sorted from small to large. Return the index of target, or the index where it should be inserted to keep the list sorted. Use binary search.",
        "insert_position(nums, target)",
        [[[1, 3, 5, 6], 5], [[1, 3, 5, 6], 2], [[], 4], [[1, 3], 9], [[1, 3], 0], [[4], 4]],
        "def insert_position(nums, target):\n    lo, hi = 0, len(nums)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid\n    return lo\n",
        ["After the loop ends, which variable holds the answer when target is missing?", "Does your loop still shrink the range when only two numbers are left?"]),
    _py("py-merge-intervals", "Merge interview slots", "Searching and sorting", "Medium",
        "slots is a list of [start, end] times. Join the ones that overlap or touch, and return the result sorted by start time.",
        "merge_slots(slots)",
        [[[[1, 3], [2, 6], [8, 10]]], [[[1, 4], [4, 5]]], [[]], [[[5, 6], [1, 2]]], [[[1, 10], [2, 3]]], [[[6, 8], [1, 9], [2, 4]]]],
        "def merge_slots(slots):\n    out = []\n    for start, end in sorted(slots):\n        if out and start <= out[-1][1]:\n            out[-1][1] = max(out[-1][1], end)\n        else:\n            out.append([start, end])\n    return out\n",
        ["What becomes easier once the slots are sorted by start time?", "What if one slot sits fully inside another?"]),
    _py("py-top-k", "Most wanted skills", "Searching and sorting", "Medium",
        "Return the k most frequent words in words, most frequent first. If two words are equally frequent, the one that comes first alphabetically goes first.",
        "top_skills(words, k)",
        [[["sql", "python", "sql", "java", "python", "sql"], 2], [["b", "a"], 1], [[], 3], [["x"], 5], [["c", "b", "a", "b", "c"], 3]],
        "def top_skills(words, k):\n    counts = {}\n    for w in words:\n        counts[w] = counts.get(w, 0) + 1\n    return sorted(counts, key=lambda w: (-counts[w], w))[:k]\n",
        ["How can one sort put bigger counts first and still break ties alphabetically?", "What happens when k is larger than the number of different words?"]),
    _py("py-paginate", "One page of results", "Backend logic", "Easy",
        "Return the items on the given page. Pages start at 1 and hold size items. Return an empty list when page or size is below 1, or when the page is past the end.",
        "paginate(items, page, size)",
        [[["a", "b", "c", "d", "e"], 2, 2], [["a", "b"], 5, 2], [["a", "b", "c"], 0, 2], [["a", "b", "c"], 2, 2], [[], 1, 10], [["a"], 1, 0]],
        "def paginate(items, page, size):\n    if page < 1 or size < 1:\n        return []\n    start = (page - 1) * size\n    return items[start:start + size]\n",
        ["Which index does page 2 start at when each page holds 2 items?", "What does Python give back for a slice past the end of a list?"]),
    _py("py-validate", "Check a sign-up form", "Backend logic", "Medium",
        "form is a dictionary. Return the list of bad fields in this order: 'name' if it is missing or blank, 'email' if it is missing or has no '@', 'cgpa' if it is missing or not between 0 and 10.",
        "bad_fields(form)",
        [[{"name": "Asha", "email": "a@b.in", "cgpa": 8.2}], [{"name": " ", "email": "ab.in", "cgpa": 11}], [{}], [{"name": "Dev", "email": "d@x.in", "cgpa": 0}], [{"name": "Dev", "cgpa": 10}]],
        "def bad_fields(form):\n    bad = []\n    if not (form.get('name') or '').strip():\n        bad.append('name')\n    if '@' not in (form.get('email') or ''):\n        bad.append('email')\n    cgpa = form.get('cgpa')\n    if cgpa is None or not 0 <= cgpa <= 10:\n        bad.append('cgpa')\n    return bad\n",
        ["What is the difference between form['name'] and form.get('name') when the key is missing?", "Is a CGPA of 0 missing, or is it a valid number?"]),
    _py("py-rate-limit", "Too many requests", "Backend logic", "Medium",
        "times is a sorted list of request times in seconds. A request is allowed if fewer than limit requests were allowed in the window seconds before it. A request exactly window seconds old no longer counts. Return a list of True or False, one for each request.",
        "allow_requests(times, limit, window)",
        [[[1, 2, 3, 11], 2, 10], [[5, 5, 5], 1, 10], [[], 3, 10], [[0, 10, 20], 1, 10], [[1, 2, 3, 4], 5, 60], [[0, 1, 9, 10, 11], 2, 10]],
        "def allow_requests(times, limit, window):\n    allowed, out = [], []\n    for t in times:\n        allowed = [a for a in allowed if t - a < window]\n        ok = len(allowed) < limit\n        if ok:\n            allowed.append(t)\n        out.append(ok)\n    return out\n",
        ["Should a request that was refused count towards the limit?", "Which old requests can you forget before checking the next one?"]),
    _sql("sql-high-cgpa", "Students above a cutoff", "SQL queries", "Easy",
         "List the name and cgpa of students with a cgpa of 8 or more, highest cgpa first.",
         "SELECT name, cgpa FROM students WHERE cgpa >= 8 ORDER BY cgpa DESC",
         ["Does 8.0 itself count?", "Which keyword puts the largest value first?"], ordered=True),
    _sql("sql-branch-average", "Average by branch", "SQL queries", "Easy",
         "Show each branch and its average cgpa, but only for branches with at least two students.",
         "SELECT branch, AVG(cgpa) FROM students GROUP BY branch HAVING COUNT(*) >= 2",
         ["Which clause filters groups instead of rows?", "Can WHERE use COUNT(*)?"]),
    _sql("sql-offers", "Who has an offer?", "SQL queries", "Easy",
         "List the student name and company for every application with the status OFFERED.",
         "SELECT s.name, d.company FROM applications a JOIN students s ON s.id = a.student_id JOIN drives d ON d.id = a.drive_id WHERE a.status = 'OFFERED'",
         ["How many tables do you need to join to get both the name and the company?", "Which columns link the tables?"]),
    _sql("sql-no-applications", "Students who never applied", "SQL queries", "Medium",
         "List the names of students who have not applied to any drive.",
         "SELECT s.name FROM students s LEFT JOIN applications a ON a.student_id = s.id WHERE a.student_id IS NULL",
         ["Which join keeps students that have no match?", "How do you test for NULL in SQL?"]),
    _sql("sql-drive-counts", "Applications for each drive", "SQL queries", "Medium",
         "Show each company and how many applications its drive has. Include drives with zero applications.",
         "SELECT d.company, COUNT(a.student_id) FROM drives d LEFT JOIN applications a ON a.drive_id = d.id GROUP BY d.id, d.company",
         ["What does COUNT(*) give for a drive with no applications after a LEFT JOIN?", "What if you count a column from the applications table instead?"]),
    _sql("sql-branch-topper", "Top student in each branch", "SQL queries", "Medium",
         "Show the branch, name and cgpa of the student with the highest cgpa in each branch.",
         "SELECT branch, name, cgpa FROM students s WHERE cgpa = (SELECT MAX(cgpa) FROM students WHERE branch = s.branch)",
         ["If you only use GROUP BY branch, which name goes with the maximum?", "Can an inner query find the highest cgpa for the same branch?"]),
]

TOPICS = {"Python": ["Arrays and sliding window", "Strings and hash maps", "Searching and sorting", "Backend logic"], "SQL": ["SQL queries"]}

# points: (what a good answer covers, words that show it, how to say it in an interview)
CONCEPTS: dict[str, dict[str, Any]] = {
    "index": {
        "title": "Database index", "question": "What is a database index, and what does it cost you?",
        "points": [
            ("It helps find rows faster", ["fast", "quick", "speed", "jaldi", "tez", "जल्दी", "तेज", "तेज़", "लवकर"], "An index lets the database find matching rows quickly."),
            ("It avoids reading the whole table", ["full scan", "table scan", "whole table", "entire table", "every row", "all rows", "poora table", "pura table", "puri table", "sab rows", "पूरा", "पूरी", "संपूर्ण"], "Without it, the database has to scan the whole table."),
            ("It keeps values sorted, usually in a B-tree", ["b-tree", "btree", "b tree", "sorted", "tree", "log n", "sort"], "It is usually a B-tree that keeps the values sorted, so a lookup takes about log N steps."),
            ("It makes writes slower and takes space", ["write", "insert", "slower", "slow ho", "storage", "disk space", "extra space", "more space", "takes space", "zyada space", "space le", "extra memory", "जगह", "dheere", "dhima"], "The cost is extra storage and slower inserts and updates, so I only index columns I filter or join on."),
        ],
    },
    "process-thread": {
        "title": "Process and thread", "question": "What is the difference between a process and a thread?",
        "points": [
            ("A process is a running program", ["running program", "program that is running", "process is a program", "program in execution", "chalta hua program", "chal raha program", "program run", "own program", "independent", "alag program"], "A process is a program that is running."),
            ("Processes have separate memory", ["separate memory", "own memory", "address space", "alag memory", "apni memory", "isolated", "अलग"], "Each process has its own memory space."),
            ("Threads share memory", ["share", "shared", "same memory", "common memory", "ek hi memory", "साझा"], "Threads live inside a process and share its memory."),
            ("Threads are lighter but need care", ["light", "cheaper", "race", "lock", "sync", "halka", "crash", "context switch"], "Threads are lighter to create and switch, but shared data needs locks to avoid race conditions."),
        ],
    },
    "acid": {
        "title": "Transactions and ACID", "question": "Explain what a database transaction guarantees.",
        "points": [
            ("All or nothing", ["all or nothing", "completes fully", "atomic", "rollback", "roll back", "sab ya kuch nahi", "poora ya", "pura ya", "undo"], "A transaction either completes fully or is rolled back."),
            ("Data stays valid", ["consisten", "valid", "rules", "constraint", "sahi state"], "It takes the database from one valid state to another."),
            ("Transactions do not disturb each other", ["isolat", "at the same time", "concurrent", "parallel", "ek saath", "disturb", "interfere"], "Transactions running at the same time do not see each other's half-finished work."),
            ("Saved work survives a crash", ["durab", "crash", "permanent", "power", "saved", "save ho"], "Once it is committed, the change survives a crash."),
        ],
    },
    "hash-map": {
        "title": "Hash map", "question": "How does a hash map work, and when would you use one?",
        "points": [
            ("It stores keys with values", ["key", "value", "pair", "dictionary", "dict"], "A hash map stores values under keys."),
            ("A hash function picks the place", ["hash function", "hashing", "hash code", "bucket", "index nikal", "hash karke"], "A hash function turns the key into a bucket position."),
            ("Lookup is constant time on average", ["o(1)", "constant", "fast", "jaldi", "tez", "seedha", "direct"], "So lookup, insert and delete are O(1) on average."),
            ("Two keys can land in one place", ["collision", "chain", "same bucket", "same index", "takra", "o(n)", "linked list", "probing"], "When two keys land in the same bucket, that is a collision, handled by chaining or probing."),
        ],
    },
    "rest": {
        "title": "REST API", "question": "How would you design a REST API for student applications?",
        "points": [
            ("Each thing has its own URL", ["resource", "url", "endpoint", "/students", "/applications", "route"], "I model each resource with its own URL, such as /applications."),
            ("HTTP methods show the action", ["get ", "get,", "post", "put ", "put,", "patch", "http method"], "I use GET to read, POST to create, PUT or PATCH to change and DELETE to remove."),
            ("Status codes show the result", ["status code", "404", "200", "201", "400", "401", "422", "500"], "I return clear status codes, such as 201 for created and 404 for not found."),
            ("Requests are checked and secured", ["valid", "auth", "token", "login", "permission", "secure", "check who", "check ki"], "Every request is validated, and access is checked on the server."),
        ],
    },
    "cache": {
        "title": "Caching", "question": "A page is slow because of repeated database reads. How would caching help, and what can go wrong?",
        "points": [
            ("Keep often-used data close", ["store", "save", "redis", "fast memory", "in memory", "in-memory", "copy", "rakh", "yaad"], "A cache keeps a copy of data that is read often in fast memory."),
            ("The database gets fewer requests", ["fewer", "less load", "reduce", "load drops", "kam load", "load kam", "database pe", "repeated", "baar baar", "bar bar"], "Repeated reads no longer reach the database, so its load drops."),
            ("Cached data can be old", ["stale", "old data", "outdated", "purana", "inconsistent", "sync", "पुराना"], "The risk is stale data when the original changes."),
            ("Expire or clear it", ["expire", "expiry", "ttl", "invalidat", "refresh", "clear", "evict", "lru"], "I set an expiry time and clear the entry when the data is updated."),
        ],
    },
    "oop": {
        "title": "Object-oriented programming", "question": "Explain the main ideas of object-oriented programming with an example.",
        "points": [
            ("A class is a design, an object is a real one", ["class", "object", "blueprint", "instance", "naksha"], "A class is a blueprint, and an object is one instance of it."),
            ("Encapsulation hides the inside", ["encapsul", "hide", "private", "chhupa", "chupa", "protect"], "Encapsulation keeps data private and exposes only safe methods."),
            ("Inheritance reuses code", ["inherit", "parent", "child", "extend", "reuse", "base class"], "Inheritance lets a child class reuse and extend its parent."),
            ("Polymorphism: same call, different behaviour", ["polymorph", "overrid", "overload", "different behav", "alag behav", "same method", "same function", "many forms"], "Polymorphism lets the same call behave differently for each type."),
        ],
    },
    "project": {
        "title": "Talk about your project", "question": "Tell me about a project you built and a hard problem you solved in it.",
        "points": [
            ("What it does and for whom", ["user", "student", "customer", "app", "website", "system", "platform", "helps", "tool", "ke liye", "के लिए"], "It helps this group of people do this one job."),
            ("What you did yourself", ["i built", "i wrote", "i designed", "i made", "my role", "my part", "i worked", "i was responsible", "maine", "meine", "mera role", "मैंने", "मी "], "My part was to design and build this piece."),
            ("The hard problem", ["problem", "challenge", "difficult", "bug", "issue", "slow", "fail", "mushkil", "dikkat", "मुश्किल", "अडचण"], "The hardest problem was this, and this is what caused it."),
            ("What you did and the result", ["result", "solved", "fixed", "improved", "reduced", "after that", "so now", "learned", "learnt", "solve kiya", "theek", "%", "seekha"], "I fixed it by doing this, and the result improved by this much."),
        ],
    },
    "teamwork": {
        "title": "Disagreement in a team", "question": "Tell me about a time you disagreed with a teammate. What did you do?",
        "points": [
            ("The situation", ["project", "team", "hackathon", "assignment", "deadline", "when we", "during", "jab", "college"], "We were working on this project with a tight deadline."),
            ("What you disagreed about", ["disagree", "wanted", "different", "opinion", "but he", "but she", "but they", "alag", "nahi maan"], "We disagreed about which approach to use."),
            ("You listened and talked", ["listen", "discuss", "talk", "asked", "understand", "explain", "suna", "samjh", "baat ki", "compare"], "I listened to their reasons and explained mine."),
            ("How it ended", ["finally", "result", "decided", "agreed", "in the end", "learned", "learnt", "completed", "won", "aakhir", "finish", "seekha"], "We tested both ideas, agreed on one and finished on time."),
        ],
    },
}

# Interview questions a role can get; "project" or "teamwork" is always the second one
ROLES = {
    "Backend Developer": {"concepts": ["index", "rest", "cache", "acid", "process-thread"], "coding": ["Python", "Python"]},
    "Data Analyst": {"concepts": ["index", "acid", "hash-map"], "coding": ["SQL", "SQL"]},
    "Software Engineer": {"concepts": ["oop", "hash-map", "process-thread", "rest"], "coding": ["Python", "SQL"]},
}
