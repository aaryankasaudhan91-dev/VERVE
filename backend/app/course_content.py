"""Lessons and checkpoint questions for the built-in courses: (title, notes, [(question, options, answer index, why)])."""

from __future__ import annotations

import json

LESSONS: dict[str, list[tuple[str, list[str], list[tuple[str, list[str], int, str]]]]] = {
    "crs-sql-tuning": [
        ("Module 1: How indexes work", ["A **B-tree index** keeps values sorted, so the database can find a row without reading the whole table.", "Indexes speed up reads but every insert and update must also update the index.", "Index the columns you filter, join or sort on."], [
            ("Which query is most helped by a B-tree index on students(roll_no)?", ["SELECT COUNT(*) FROM students", "SELECT * FROM students", "SELECT * FROM students WHERE roll_no = 'CS21'", "DELETE FROM students"], 2, "The index lets the database jump straight to one roll number."),
            ("What is the cost of adding many indexes to a table?", ["Inserts and updates get slower", "SELECT stops working", "Rows are deleted", "Primary keys are removed"], 0, "Each write must also update every index."),
            ("Roughly how does a B-tree lookup grow with the number of rows N?", ["O(N^2)", "O(log N)", "O(N)", "O(N log N)"], 1, "Each level of the tree cuts the search space many times over."),
        ]),
        ("Module 2: Joins", ["**INNER JOIN** keeps only rows that match in both tables.", "**LEFT JOIN** keeps every row from the left table and fills gaps with NULL.", "Index the foreign key you join on."], [
            ("You need every student, including those with no applications. Which join from students to applications?", ["INNER JOIN", "CROSS JOIN", "SELF JOIN", "LEFT JOIN"], 3, "LEFT JOIN keeps students even when nothing matches."),
            ("After that LEFT JOIN, how do you find students with no application?", ["WHERE applications.id = 0", "WHERE applications.id IS NULL", "WHERE applications.id = NULL", "HAVING COUNT(*) = 1"], 1, "Unmatched rows hold NULL, and NULL is tested with IS NULL."),
            ("A join on applications.student_id is slow. What is the first thing to check?", ["Whether student_id is indexed", "The table name length", "The column order in SELECT", "The font in the editor"], 0, "Without an index, the database may scan the table for each match."),
        ]),
        ("Module 3: Reading a query plan", ["**EXPLAIN** shows how the database will run a query.", "A full table scan on a large table often means an index is missing.", "A composite index on (a, b) works for a filter on a, or on a and b."], [
            ("What does EXPLAIN show?", ["The table's backup history", "Who wrote the query", "How the database plans to run the query", "The query's result in colour"], 2, "It lists the scans, joins and indexes the planner chose."),
            ("Index on (branch, cgpa). Which filter can use it best?", ["WHERE cgpa > 8", "WHERE name = 'Asha'", "WHERE UPPER(branch) = 'CSE'", "WHERE branch = 'CSE' AND cgpa > 8"], 3, "A composite index is used from its first column onwards."),
            ("Why can WHERE LOWER(email) = 'a@b.in' ignore an index on email?", ["Emails cannot be indexed", "The index stores email, not LOWER(email)", "LOWER is not valid SQL", "Indexes only hold numbers"], 1, "Wrapping the column in a function hides it from a plain index."),
        ]),
    ],
    "crs-docker-backend": [
        ("Module 1: Images and containers", ["An **image** is a read-only template. A **container** is a running copy of it.", "Files written inside a container are lost when it is removed, unless you use a **volume**.", "Publish a port to reach the app from your machine."], [
            ("What is the relation between an image and a container?", ["They are the same thing", "A container is a running instance of an image", "An image is a running container", "A container builds the operating system"], 1, "One image can start many containers."),
            ("What does docker run -p 8080:80 web do?", ["Sends host port 8080 to container port 80", "Limits memory to 80 MB", "Starts 80 containers", "Sends container port 8080 to host port 80"], 0, "The order is host:container."),
            ("How do you keep database files after the container is removed?", ["Restart it daily", "Use a bigger image", "Rename the container", "Store them in a volume"], 3, "Volumes live outside the container's own file system."),
        ]),
        ("Module 2: Writing a Dockerfile", ["Each instruction adds a **layer**, and unchanged layers are reused.", "Copy the dependency list and install first, then copy your code.", "**CMD** sets the default command when the container starts."], [
            ("Why copy requirements.txt and install before copying the source code?", ["Python needs it alphabetically", "It hides the source code", "The install layer is reused when only code changes", "It makes the image public"], 2, "Dependencies change less often than code, so the cached layer is kept."),
            ("Which instruction sets the default command at container start?", ["CMD", "FROM", "COPY", "EXPOSE"], 0, "CMD runs at start; RUN runs while building."),
            ("What does a .dockerignore file do?", ["Stops containers from starting", "Keeps listed files out of the build", "Deletes old images", "Blocks network access"], 1, "It keeps things like .git and .env out of the image."),
        ]),
        ("Module 3: Multi-stage builds and Compose", ["A **multi-stage build** compiles in one stage and copies only the result to a small final image.", "**Compose** starts several services from one file.", "Services on the same Compose network reach each other by service name."], [
            ("What is the main gain from a multi-stage build?", ["More layers to download", "Automatic testing", "Free hosting", "A smaller final image without build tools"], 3, "Only the finished output is copied into the last stage."),
            ("In Compose, how does the api service reach a service named db?", ["At localhost", "At the host name db", "Only by a fixed IP", "It cannot"], 1, "Compose gives each service a DNS name."),
            ("Where should a database password go?", ["In the Dockerfile", "In the image name", "Passed in at run time, as a secret or environment variable", "In a public README"], 2, "Anything written into an image can be read by whoever has it."),
        ]),
    ],
    "crs-fastapi-prod": [
        ("Module 1: Routes and validation", ["A **path parameter** is part of the URL. A **query parameter** comes after the question mark.", "**Pydantic** models check the request body for you.", "Invalid input gets a 422 response automatically."], [
            ("In @app.get('/students/{sid}'), what is sid?", ["A query parameter", "A header", "A path parameter", "A cookie"], 2, "It is part of the URL path."),
            ("What does FastAPI return when a body fails Pydantic validation?", ["422", "200", "301", "500"], 0, "422 lists which fields were wrong."),
            ("Which code best fits a record that does not exist?", ["200", "404", "401", "503"], 1, "404 means the resource was not found."),
        ]),
        ("Module 2: Async and dependencies", ["Use **async def** when you await non-blocking work.", "A blocking call inside async def holds up every other request.", "**Depends** shares things like sign-in checks between routes."], [
            ("What happens if you call time.sleep(5) inside an async def route?", ["Nothing, it is ignored", "Only that user waits", "The server restarts", "Other requests on that event loop wait too"], 3, "A blocking call stops the event loop. Use await asyncio.sleep instead."),
            ("What is Depends mainly used for?", ["Styling pages", "Sharing logic such as sign-in checks", "Installing packages", "Renaming routes"], 1, "Dependencies run before the route and pass in their result."),
            ("A signed-in student opens an officer-only route. Which code fits?", ["403", "200", "404", "201"], 0, "They are known but not allowed: 403 Forbidden."),
        ]),
        ("Module 3: Testing and security", ["**TestClient** calls your API without starting a server.", "Use **parameterised queries** so input is never run as SQL.", "Store passwords only as salted hashes."], [
            ("What does TestClient let you do?", ["Design the database", "Call routes in tests without running a server", "Host the API", "Send emails"], 1, "It sends requests straight to the app object."),
            ("Which is safe from SQL injection?", ["f\"... WHERE id = '{sid}'\"", "\"... WHERE id = '\" + sid + \"'\"", "execute(\"... WHERE id = ?\", (sid,))", "\"... WHERE id = %s\" % sid"], 2, "The value is sent separately and never treated as SQL."),
            ("How should passwords be stored?", ["As a salted hash", "As plain text", "In the URL", "Encoded in Base64"], 0, "Base64 can be reversed by anyone; a salted hash cannot."),
        ]),
    ],
    "crs-aptitude-sprint": [
        ("Module 1: Percentages and averages", ["Percentage change = change divided by the **original** value, times 100.", "Average = total divided by count.", "Work out totals first when an average changes."], [
            ("A price rises from 400 to 500. What is the percentage increase?", ["20%", "25%", "80%", "100%"], 1, "100 divided by 400 is 25%."),
            ("The average of 5 numbers is 20. A sixth number, 32, is added. What is the new average?", ["26", "21", "24", "22"], 3, "(100 + 32) / 6 = 22."),
            ("A value goes up 10%, then down 10%. What is the net change?", ["1% decrease", "No change", "1% increase", "10% decrease"], 0, "1.1 x 0.9 = 0.99."),
        ]),
        ("Module 2: Time, work and speed", ["If someone finishes in n days, they do **1/n** of the work each day.", "Speed = distance divided by time.", "Multiply km/h by 5/18 to get m/s."], [
            ("A finishes a job in 6 days and B in 12. How long together?", ["9 days", "3 days", "4 days", "18 days"], 2, "1/6 + 1/12 = 1/4 of the job each day."),
            ("What is 72 km/h in m/s?", ["20", "72", "25", "12"], 0, "72 x 5/18 = 20."),
            ("A 150 m train passes a pole in 10 seconds. What is its speed?", ["10 m/s", "15 m/s", "150 m/s", "1.5 m/s"], 1, "150 / 10 = 15 m/s."),
        ]),
        ("Module 3: Probability and logic", ["Probability = favourable outcomes divided by total outcomes.", "For independent events, **multiply** the probabilities.", "In a series, check the differences first."], [
            ("Two fair coins are tossed. What is the chance of two heads?", ["1/2", "1/3", "3/4", "1/4"], 3, "1/2 x 1/2 = 1/4."),
            ("What comes next: 2, 6, 12, 20, 30, ?", ["40", "42", "36", "44"], 1, "The differences are 4, 6, 8, 10, so the next is 12."),
            ("All coders are readers. Some readers are singers. What must be true?", ["Some coders are singers", "All readers are coders", "Every coder is a reader", "No coder is a singer"], 2, "The singers may be readers who are not coders."),
        ]),
    ],
}


def lesson_fields(course_id: str, order: int) -> tuple[str, str, str]:
    """Title, notes and quiz JSON for one built-in lesson."""
    title, notes, quiz = LESSONS[course_id][order - 1]
    return (
        title,
        "\n".join(f"- {n}" for n in notes),
        json.dumps([{"q": q, "options": o, "answer": a, "rationale": why} for q, o, a, why in quiz]),
    )
