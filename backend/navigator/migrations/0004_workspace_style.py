from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("navigator", "0003_sitefile"),
    ]

    operations = [
        migrations.AddField(
            model_name="workspace",
            name="style",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
