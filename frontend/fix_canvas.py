import re

with open('src/components/world/WorldCanvas.tsx', 'r') as f:
    content = f.read()

# The issue is that the PostProcessing component is malformed.
# Let me find the PostProcessing component definition and fix it.

# Find the PostProcessing component definition
pattern = r'(const PostProcessing: React\.FC<\{ quality: string \}> = \(\{ quality \}\) => \{[\s\S]*?return null;\s*\})'

match = re.search(pattern, content)
if match:
    print("Found PostProcessing component")
    print(match.group(0)[:500])
else:
    print("PostProcessing component not found with regex")

# Let's also check the structure around line 405
lines = content.split('\n')
for i in range(400, 450):
    print(f'{i+1:4}: {lines[i]}')

# The issue is that the PostProcessing component body is outside the function
# We need to move everything from line 405 to the end of the component into the function body

# Find the end of the PostProcessing component
# It should end with "return null; }" followed by a semicolon for the variable assignment

# Let's find the end of the PostProcessing component
post_processing_start = content.find('const PostProcessing: React.FC<{ quality: string }> = ({ quality }) => {')
if post_processing_start == -1:
    print("Could not find PostProcessing component start")
else:
    print(f"PostProcessing starts at index {post_processing_start}")

# Find the end of the function (return null; })
func_end = content.find('return null;\n}', post_processing_start)
if func_end == -1:
    print("Could not find function end")
else:
    print(f"Function ends at index {func_end}")

# The component should end with "};"
comp_end = content.find('};', func_end)
if comp_end == -1:
    print("Could not find component end")
else:
    print(f"Component ends at index {comp_end}")

# The content between the function end and the next component is the orphaned code
# We need to move it inside the function

# Let's reconstruct the PostProcessing component properly
# Everything from the start of the component to the "return null; }" should be the function body
# Then there should be a semicolon for the variable assignment

# Find where the orphaned code starts (after the function end)
orphan_start = func_end + len('return null;\n}')
# Find the next component start (Lighting)
lighting_start = content.find('const Lighting:', post_processing_start)
if lighting_start == -1:
    lighting_start = content.find('const Lighting:', post_processing_start)

print(f"Orphan code starts at: {orphan_start}")
print(f"Lighting starts at: {lighting_start}")

# The orphaned code is between func_end and lighting_start
orphan_code = content[func_end:lighting_start]
print(f"Orphan code length: {len(orphan_code)}")
print(f"Orphan code preview: {orphan_code[:200]}")