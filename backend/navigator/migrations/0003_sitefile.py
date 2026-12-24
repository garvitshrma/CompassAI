from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("navigator", "0002_verification_and_questions"),
    ]

    operations = [
        migrations.CreateModel(
            name="SiteFile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("site_id", models.CharField(db_index=True, max_length=253)),
                ("name", models.CharField(max_length=64)),
                ("data", models.BinaryField()),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "constraints": [models.UniqueConstraint(fields=("site_id", "name"), name="unique_site_file")],
            },
        ),
    ]
